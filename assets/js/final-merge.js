"use strict";

/* Odyssey Survivor — Final Merge Ceremony v1.0.0
   All data lives in the browser; no API or Google Sheets write access. */
const MergeCore = (() => {
    const TRIBES = Object.freeze([{id:"mangopare",capacity:12}]);
    const KEY = "odyssey-nz-all-stars-final-merge-v1";
    const STAGE = "final-merge";
    const INITIAL_KEY = "odyssey-nz-all-stars-initial-ceremony-v1";
    const TIMING = Object.freeze({
        duration:63.240, tolerance:.25,
        // User-uploaded tribal rock version; measured percussive onset accents, ~120 BPM.
        dissolve:4.056, emerge:6.066,
        starts:Object.freeze([8.052,12.038,16.029,20.020,24.030,28.011,
          32.002,35.998,40.009,44.000,47.986,52.002]),
        finale:56.018, selected:.25, reveal:.50, placement:.75
    });
    const nameKey = name => name.normalize("NFC").replace(/\s+/g," ").trim().toLowerCase();

    function parseRoster(raw, count) {
        const rows = raw.replace(/\r\n?/g,"\n").replace(/\n+$/,"").split("\n");
        if (rows.length !== count) throw Error("Expected "+count+" contestant rows; received "+rows.length+".");
        const names = rows.map((row,i)=>{
            const cells = row.split("\t"), label="Pasted row "+(i+1)+": ";
            if (cells.length>2) throw Error(label+"paste only First Name and Last Name.");
            if (/[\u0000-\u0008\u000B-\u001F\u007F]/.test(row)) throw Error(label+"unsupported control character.");
            const first=cells[0].trim(), last=(cells[1]||"").trim();
            if (!first) throw Error(label+"a first name is required. Blank rows are not permitted.");
            return last ? first+" "+last : first;
        });
        if (new Set(names.map(nameKey)).size!==count) throw Error("Duplicate contestant names detected. Each displayed name must be unique.");
        return names;
    }
    function validateAssignments(assignments,names) {
        if(!Array.isArray(names)||names.length!==12||!Array.isArray(assignments)||assignments.length!==12) return false;
        const seen=new Set();
        for(let i=0;i<assignments.length;i++){
            const a=assignments[i];
            if(!a || !Number.isInteger(a.originalIndex) || a.originalIndex<0 || a.originalIndex>=12 ||
               a.name!==names[a.originalIndex] || a.revealOrder!==i+1 || !TRIBES.some(t=>t.id===a.tribe) ||
               seen.has(a.originalIndex)) return false;
            seen.add(a.originalIndex);
        }
        return TRIBES.every(t=>assignments.filter(a=>a.tribe===t.id).length===12);
    }
    function mapRows(full, assignments) {
        if(full.length!==30||new Set(full.map(nameKey)).size!==30||assignments.length!==12) throw Error("A unique 30-name Master Roster and completed 12-name draw are required.");
        const lookup=new Map(assignments.map(a=>[nameKey(a.name),a.tribe]));
        if(lookup.size!==12) throw Error("Assignments contain duplicate names.");
        const rows=full.map((name,i)=>({row:i+12,name,tribe:lookup.get(nameKey(name))||null}));
        const matched=rows.filter(r=>r.tribe);
        if(matched.length!==12){
            const known=new Set(full.map(nameKey));
            const missing=assignments.filter(a=>!known.has(nameKey(a.name))).map(a=>a.name);
            throw Error("Could not match all 12 contestants. Missing: "+missing.join(", ")+". Check spelling and the complete unfiltered roster.");
        }
        // Group only consecutive active sheet rows. Eliminated rows are never pasted over.
        const blocks=[];
        for(const r of matched){
            const prior=blocks[blocks.length-1];
            if(prior && prior.end+1===r.row){prior.end=r.row;prior.rows.push(r);}
            else blocks.push({start:r.row,end:r.row,rows:[r]});
        }
        return {rows,blocks};
    }
    function phaseAt(time) {
        if(time<TIMING.dissolve) return {phase:"opening",index:-1,placed:0};
        if(time<TIMING.emerge) return {phase:"dissolving",index:-1,placed:0,fraction:(time-TIMING.dissolve)/(TIMING.emerge-TIMING.dissolve)};
        if(time<TIMING.starts[0]) return {phase:"emerging",index:-1,placed:0,fraction:(time-TIMING.emerge)/(TIMING.starts[0]-TIMING.emerge)};
        if(time>=TIMING.finale) return {phase:"finale",index:12,placed:12};
        let i=TIMING.starts.length-1;
        while(i>0 && time<TIMING.starts[i])i--;
        const begin=TIMING.starts[i],end=TIMING.starts[i+1]??TIMING.finale,f=(time-begin)/(end-begin);
        return {phase:f<TIMING.selected?"roulette":f<TIMING.reveal?"selected":f<TIMING.placement?"reveal":"placement",index:i,placed:i+(f>=TIMING.placement?1:0),fraction:f};
    }
    function readBackup(obj) {
        if(!obj||obj.version!==1||obj.stage!==STAGE||obj.state!=="completed"||
           !Array.isArray(obj.names)||obj.names.some(n=>typeof n!=="string")||
           typeof obj.completedAt!=="string"||!Number.isFinite(Date.parse(obj.completedAt)))
            throw Error("Not a valid final-merge results backup.");
        const names=parseRoster(obj.names.join("\n"),12);
        if(!validateAssignments(obj.assignments,names)) throw Error("Backup has invalid assignment or tribe counts.");
        const assignments=obj.assignments.map(({name,originalIndex,tribe,revealOrder})=>({name,originalIndex,tribe,revealOrder}));
        return {names,assignments,completedAt:obj.completedAt,musicMuted:!!obj.musicMuted,oceanEnabled:obj.oceanEnabled!==false};
    }
    return Object.freeze({TRIBES,KEY,STAGE,INITIAL_KEY,TIMING,parseRoster,validateAssignments,mapRows,phaseAt,readBackup,nameKey});
})();

(() => {
    const C=MergeCore,$=id=>document.getElementById(id);
    const p=$("presentation"),audio=$("ceremonyAudio"),input=$("contestantRoster"),master=$("masterRoster");
    const rosterFeedback=$("rosterFeedback"),message=$("resultMessage"),status=$("ceremonyStatus");
    const resultButtons=["downloadButton","replayButton","backupButton"];
    const tribeNames=Object.fromEntries(MergeResults.tribes.map(t=>[t.id,t.name]));
    const colors=Object.fromEntries(MergeResults.tribes.map(t=>[t.id,t.color]));
    let state="standby",names=[],assignments=[],completedAt=null;
    let map=null,storageConflict=false,recoveryRequired=false,storageAvailable=true,lastSaved=null,oceanEnabled=true;
    let frame=null,lastSignature="",lastPlaced=-1,token=0,busy=false,audioReady=false,buffering=false;
    const active=()=>state==="starting"||state==="running"||state==="paused";
    const official=()=>assignments.length===12&&C.validateAssignments(assignments,names);
    const say=(el,text,error=false)=>{el.textContent=text;el.style.color=error?"#f39764":"#d8e8ca";};
    const setStatus=(text,error=false)=>say(status,text,error);
    const setMessage=(text,error=false)=>say(message,text,error);
    const data=()=>({version:1,stage:C.STAGE,state:official()?"completed":"draft",names,assignments,completedAt,
        raw:input.value,musicMuted:audio.muted,oceanEnabled});
    function save() {
        if(storageConflict||recoveryRequired||!storageAvailable) return false;
        try{
            if(localStorage.getItem(C.KEY)!==lastSaved){
                storageConflict=true;
                setMessage("Another tab changed the merge data. Close this tab and reopen before starting or resetting.",true);
                return false;
            }
            const raw=JSON.stringify(data());localStorage.setItem(C.KEY,raw);lastSaved=raw;return true;
        }catch(e){storageAvailable=false;setMessage("Browser storage is unavailable. Save an official backup before closing.",true);return false;}
    }
    function updateControls() {
        const locked=active()||busy||storageConflict;
        const done=state==="completed"&&official();
        input.disabled=locked||recoveryRequired||official();
        $("validateButton").disabled=locked||recoveryRequired||official()||!input.value.trim();
        $("startButton").disabled=locked||recoveryRequired||state!=="ready"||!storageAvailable||!audioReady;
        $("resetButton").disabled=locked;
        $("restoreButton").disabled=locked;
        $("fullscreenOnStart").disabled=active()||busy||!document.fullscreenEnabled;
        $("fullscreenButton").disabled=!document.fullscreenEnabled;
        $("pauseButton").disabled=!(state==="running"||state==="paused");
        $("pauseButton").textContent=state==="paused"?"Resume Ceremony":"Pause Ceremony";
        $("resultsPanel").hidden=!done;
        resultButtons.forEach(id=>$(id).disabled=!done||busy||(id==="replayButton"&&(!audioReady||storageConflict)));
        $("matchButton").disabled=!done||busy;
        $("useInitialRoster").disabled=!done||busy;
        master.disabled=!done||busy;
        $("verifyMapping").disabled=!done||busy||!map;
        const allowCopy=done&&!busy&&!storageConflict&&!!map&&$("verifyMapping").checked;
        $("exportBlocks").querySelectorAll("button").forEach(b=>b.disabled=!allowCopy);
    }
    function timerStatus(){
        audioReady=Number.isFinite(audio.duration)&&Math.abs(audio.duration-C.TIMING.duration)<=C.TIMING.tolerance&&!audio.error&&audio.readyState>=2;
        say($("soundtrackStatus"),audioReady
            ?"Soundtrack ready — The Convergence (Tribal Rock Edit), "+audio.duration.toFixed(2)+" seconds."
            :audio.error?"Soundtrack could not load. Check the MP3 path and refresh."
            :Number.isFinite(audio.duration)&&Math.abs(audio.duration-C.TIMING.duration)>C.TIMING.tolerance
            ?"Wrong soundtrack duration. Upload the selected Tribal Rock MP3 (approximately 63.24 seconds)."
            :"Loading soundtrack…",!!audio.error||(Number.isFinite(audio.duration)&&Math.abs(audio.duration-C.TIMING.duration)>C.TIMING.tolerance));
        updateControls();
    }
    function setPreferences(){
        $("musicButton").textContent="Music: "+(audio.muted?"OFF":"ON");
        $("musicButton").setAttribute("aria-pressed",String(!audio.muted));
        $("effectsButton").textContent="Ocean Effects: "+(oceanEnabled?"ON":"OFF");
        $("effectsButton").setAttribute("aria-pressed",String(oceanEnabled));
        p.classList.toggle("no-ocean",!oceanEnabled);
    }
    function cleanPhases(){
        for(const ph of ["opening","dissolving","emerging","roulette","selected","reveal","finale","paused"])p.classList.remove("is-"+ph);
        for(const t of C.TRIBES)$("tribe-"+t.id).classList.remove("anticipating","highlight","reveal-impact");
    }
    function renderTribes(placed,animate=false){
        const previous=lastPlaced;lastPlaced=placed;
        if(previous===placed&&!animate)return;
        for(const t of C.TRIBES){
            const members=assignments.slice(0,placed).filter(a=>a.tribe===t.id),list=$("roster-"+t.id);
            list.replaceChildren();
            for(let i=0;i<12;i++){
                const li=document.createElement("li"),entry=members[i];
                li.textContent=entry?entry.name:"—";
                if(!entry)li.classList.add("empty-slot");
                if(animate&&entry&&assignments.indexOf(entry)>=previous)li.classList.add("new-member");
                list.appendChild(li);
            }
            $("count-"+t.id).textContent=String(members.length);
        }
        $("assignedCount").textContent=String(placed);
        $("ceremonyProgress").style.width=(placed/12*100)+"%";
    }
    function showText(label,name,detail){
        $("revealLabel").textContent=label;$("contestantName").textContent=name;$("assignmentText").textContent=detail;
    }
    function standby(){
        cleanPhases();lastPlaced=-1;renderTribes(0);
        p.classList.add("is-opening");showText("THE TIDES ARE TURNING","AWAITING CEREMONY","12 castaways. One tribe. A new chapter.");
        setStatus("STANDBY");
    }
    function clearMapping(){
        map=null;$("mappingPanel").hidden=true;$("verifyMapping").checked=false;
        $("mappingTable").replaceChildren();$("exportBlocks").replaceChildren();$("clipboardFallback").hidden=true;
        say($("matchStatus"),"Paste and match the complete roster to prepare safe exports.");
        updateControls();
    }
    function resultTable(){
        const tbody=$("resultsTable");tbody.replaceChildren();
        for(const a of [...assignments].sort((x,y)=>x.originalIndex-y.originalIndex)){
            const tr=document.createElement("tr");
            for(const value of [a.name,tribeNames[a.tribe]]){
                const td=document.createElement("td");td.textContent=value;tr.appendChild(td);
            }
            tbody.appendChild(tr);
        }
    }
    function finish(reason="Ceremony complete. Save a private backup before closing.",error=false){
        token++;if(frame!==null)cancelAnimationFrame(frame);frame=null;audio.pause();
        buffering=false;state="completed";cleanPhases();lastPlaced=-1;renderTribes(12);
        p.classList.add("is-finale");showText("THE CONVERGENCE","MANGOPARE UNITED","12 castaways. One tribe. A new chapter.");
        setStatus(error?"RESULTS RECOVERED":"COMPLETE",error);
        resultTable();say(rosterFeedback,"Official assignments locked. Replay preserves the reveal order.");
        setMessage(reason,error);updateControls();
    }
    function tick(){
        if(state!=="running")return;
        if(audio.ended){finish();return;}
        const s=C.phaseAt(audio.currentTime),signature=s.phase+":"+s.index;
        if(s.placed!==lastPlaced)renderTribes(s.placed,true);
        if(signature!==lastSignature){
            lastSignature=signature;cleanPhases();
            if(s.phase==="opening"){
                p.classList.add("is-opening");showText("TWO TRIBES. ONE DESTINY.","TUATARA & HIPITOA","Their time as separate tribes is ending.");
            }else if(s.phase==="dissolving"){
                p.classList.add("is-dissolving");showText("THE TIDES COLLIDE","THE TRIBES DISSOLVE","Two currents become one.");
            }else if(s.phase==="emerging"){
                p.classList.add("is-emerging");showText("A NEW CHAPTER BEGINS","MANGOPARE","One tribe. Twelve castaways.");
            }else if(s.phase==="finale"){
                p.classList.add("is-finale");showText("THE CONVERGENCE","MANGOPARE UNITED","The individual game begins.");
            }else{
                const a=assignments[s.index];
                p.classList.add("is-"+(s.phase==="placement"?"reveal":s.phase));
                if(s.phase==="roulette")showText("THE NEXT CASTAWAY","…","The current carries them together.");
                else if(s.phase==="selected"){
                    showText("CASTAWAY REVEALED",a.name,"Joining the final tribe");
                    for(const t of C.TRIBES)if(Number($("count-"+t.id).textContent)<12)$("tribe-"+t.id).classList.add("anticipating");
                }else{
                    p.style.setProperty("--reveal-color",colors[a.tribe]);
                    $("tribe-"+a.tribe).classList.add("highlight");
                    if(s.phase==="reveal")$("tribe-"+a.tribe).classList.add("reveal-impact");
                    showText(s.phase==="placement"?"WELCOME TO MANGOPARE":"YOUR NEW TRIBE IS",a.name,tribeNames[a.tribe].toUpperCase());
                }
            }
        }
        if(buffering)p.classList.add("is-paused");
        if(s.phase==="dissolving")p.style.setProperty("--dissolve",String(Math.max(0,Math.min(1,s.fraction))));
        if(s.phase==="emerging")p.style.setProperty("--emerge",String(Math.max(0,Math.min(1,s.fraction))));
        frame=requestAnimationFrame(tick);
    }
    function validate(){
        if(active()||official()||busy||storageConflict||recoveryRequired)return;
        try{
            names=C.parseRoster(input.value,12);input.value=names.join("\n");state="ready";
            say(rosterFeedback,"12 unique remaining contestants validated. Ready for the final merge.");
            setStatus("ROSTER READY");save();
        }catch(e){names=[];state="standby";say(rosterFeedback,e.message,true);setStatus("CHECK ROSTER",true);}
        updateControls();
    }
    function prepareFullscreen(){
        if($("fullscreenOnStart").checked&&document.fullscreenEnabled&&!document.fullscreenElement)
            p.requestFullscreen().catch(()=>setMessage("Fullscreen was blocked; presentation continues in the page.",true));
    }
    async function playCeremony(replay=false){
        if(active()||busy||storageConflict||recoveryRequired||!audioReady)return;
        if(!replay){
            if(state!=="ready"||!storageAvailable)return;
            try{names=C.parseRoster(input.value,12);}catch(e){say(rosterFeedback,e.message,true);return;}
            if(!window.confirm("Merge all 12 remaining contestants into Mangopare in a randomized reveal order? The official draw will be saved before playback."))return;
            assignments=RandomizationEngine.generateAssignments(names,C.TRIBES);
            if(!C.validateAssignments(assignments,names)){assignments=[];setMessage("Assignment integrity check failed. No official draw was saved.",true);return;}
            completedAt=new Date().toISOString();
            if(!save()){
                assignments=[];completedAt=null;setMessage("Unable to save the draw safely. No official assignments were finalized.",true);updateControls();return;
            }
        }else if(!official()||!window.confirm("Replay the existing draw? Assignments and reveal order will not change."))return;
        const myToken=++token;
        buffering=false;state="starting";updateControls();cleanPhases();lastPlaced=-1;lastSignature="";renderTribes(0);p.classList.add("is-opening");showText("TWO TRIBES. ONE DESTINY.","TUATARA & HIPITOA","Their time as separate tribes is ending.");
        p.scrollIntoView({behavior:"smooth",block:"start"});
        audio.pause();audio.currentTime=0;audio.playbackRate=1;audio.loop=false;
        if(document.activeElement instanceof HTMLElement)document.activeElement.blur();
        setStatus("STARTING");
        try{
            const play=audio.play();prepareFullscreen();await play;
            if(token!==myToken||state!=="starting")return;
            state="running";setStatus("IN PROGRESS");updateControls();tick();
            if(document.hidden)pause();
        }catch(e){if(token===myToken)finish("Soundtrack playback failed. Official assignments were saved; replay when audio is available.",true);}
    }
    function pause(){
        if(state!=="running")return;
        state="paused";audio.pause();if(frame!==null)cancelAnimationFrame(frame);frame=null;
        p.classList.add("is-paused");setStatus("PAUSED");updateControls();
    }
    async function resume(){
        if(state!=="paused"||busy)return;
        const myToken=token;busy=true;updateControls();
        try{
            await audio.play();
            if(myToken!==token||state!=="paused")return;
            if(document.hidden){audio.pause();return;}
            buffering=false;state="running";p.classList.remove("is-paused");setStatus("IN PROGRESS");tick();
        }catch(e){setMessage("Unable to resume. Try again or refresh to recover the saved draw.",true);}
        finally{busy=false;updateControls();}
    }
    function togglePause(){
        if(document.activeElement instanceof HTMLElement)document.activeElement.blur();
        if(state==="running")pause();else if(state==="paused")resume();
    }
    function restoreData(obj){
        const recovered=C.readBackup(obj);names=recovered.names;assignments=recovered.assignments;completedAt=recovered.completedAt;
        input.value=names.join("\n");audio.muted=recovered.musicMuted;oceanEnabled=recovered.oceanEnabled;
        setPreferences();master.value="";clearMapping();finish("Official assignments recovered. You can replay or export them.");
    }
    function reset(){
        if(active()||busy||storageConflict)return;
        if(!window.confirm("Reset the final merge ceremony? This clears only its saved draw on this browser. Keep a backup of official results."))return;
        token++;audio.pause();if(frame!==null)cancelAnimationFrame(frame);frame=null;
        if(storageAvailable){
            try{
                if(localStorage.getItem(C.KEY)!==lastSaved){storageConflict=true;setMessage("Another tab changed the draw; reopen the page.",true);updateControls();return;}
                localStorage.removeItem(C.KEY);lastSaved=null;
            }catch(e){storageAvailable=false;setMessage("Storage reset failed; do not start an official draw.",true);}
        }
        recoveryRequired=false;state="standby";names=[];assignments=[];completedAt=null;input.value="";master.value="";clearMapping();standby();
        say(rosterFeedback,"Awaiting roster.");setMessage(storageAvailable?"Ceremony reset. All three earlier ceremonies are unaffected.":"Ceremony cleared in this window only. Storage is unavailable.",!storageAvailable);updateControls();
    }
    function populateMapping(){
        if(state!=="completed"||!official()||busy||storageConflict)return;
        clearMapping();
        try{
            const full=C.parseRoster(master.value,30);
            map=C.mapRows(full,assignments);
            master.value=full.join("\n");
            for(const r of map.rows){
                const tr=document.createElement("tr");
                if(!r.tribe)tr.classList.add("eliminated");
                for(const v of [String(r.row),r.name,r.tribe?tribeNames[r.tribe]:"SKIP — eliminated"]){
                    const td=document.createElement("td");td.textContent=v;tr.appendChild(td);
                }
                $("mappingTable").appendChild(tr);
            }
            for(const b of map.blocks){
                const el=document.createElement("div");el.className="export-block";
                const range=b.start===b.end?"H"+b.start:"H"+b.start+":H"+b.end;
                const title=document.createElement("strong");title.textContent=range;
                const detail=document.createElement("p");detail.textContent=b.rows.length+" active row"+(b.rows.length===1?"":"s")+". Paste starting in H"+b.start+".";
                const btn=document.createElement("button");btn.type="button";btn.textContent="Copy "+range;
                btn.addEventListener("click",async ()=>{
                    if(!map||!$("verifyMapping").checked||state!=="completed"||busy||storageConflict)return;
                    const t=b.rows.map(r=>tribeNames[r.tribe]).join("\n");
                    try{await navigator.clipboard.writeText(t);$("clipboardFallback").hidden=true;btn.textContent="Copied — paste at H"+b.start;setMessage("Copied "+range+". Paste values only starting at H"+b.start+".");}
                    catch(e){const f=$("clipboardFallback");f.hidden=false;f.value=t;f.focus();f.select();setMessage("Clipboard unavailable. Press Ctrl+C to copy selected text, then paste values only starting at H"+b.start+".",true);}
                });
                el.appendChild(title);el.appendChild(detail);el.appendChild(btn);$("exportBlocks").appendChild(el);
            }
            $("mappingPanel").hidden=false;
            say($("matchStatus"),"Matched 12 active contestants. Eighteen eliminated rows will be skipped. "+map.blocks.length+" safe paste block"+(map.blocks.length===1?"":"s")+". Verify the sheet before copying.");
        }catch(e){say($("matchStatus"),e.message,true);}
        updateControls();
    }
    function loadInitialRoster(){
        if(state!=="completed"||busy||storageConflict)return;
        try{
            const data=JSON.parse(localStorage.getItem(C.INITIAL_KEY)||"null");
            if(!data||data.state!=="completed"||typeof data.roster!=="string"||!Array.isArray(data.assignments)||data.assignments.length!==30)
                throw Error("No completed initial ceremony is stored in this browser. Paste all 30 worksheet names instead.");
            const full=C.parseRoster(data.roster,30);
            const indices=new Set(data.assignments.map(a=>a.originalIndex));
            if(indices.size!==30||!data.assignments.every(a=>Number.isInteger(a.originalIndex)&&a.name===full[a.originalIndex]))throw Error("Initial roster backup could not be verified. Paste the worksheet names instead.");
            master.value=full.join("\n");populateMapping();
            if(map)say($("matchStatus"),"Initial ceremony roster loaded. Compare every row against your current unfiltered Master Roster before checking verification.");
        }catch(e){say($("matchStatus"),e.message,true);}
    }
    async function graphic(tribe){
        if(state!=="completed"||!official()||busy)return;
        busy=true;updateControls();
        try{await MergeResults.graphic(assignments,tribe);setMessage("PNG download requested.");}
        catch(e){setMessage("Graphic export failed: "+e.message,true);}
        finally{busy=false;updateControls();}
    }
    input.addEventListener("input",()=>{
        if(active()||official()||storageConflict||recoveryRequired)return;
        names=[];state="standby";setStatus("STANDBY");
        const n=input.value.replace(/\r\n?/g,"\n").split("\n").filter(x=>x.trim()).length;
        say(rosterFeedback,n+" / 12 rows entered. Select Validate Roster.");
        save();updateControls();
    });
    $("validateButton").addEventListener("click",validate);
    $("startButton").addEventListener("click",()=>playCeremony());
    $("replayButton").addEventListener("click",()=>playCeremony(true));
    $("pauseButton").addEventListener("click",togglePause);
    $("resetButton").addEventListener("click",reset);
    $("fullscreenButton").addEventListener("click",async ()=>{
        try{if(document.fullscreenElement)await document.exitFullscreen();else await p.requestFullscreen();}
        catch(e){setMessage("Fullscreen is unavailable in this browser.",true);}
    });
    $("musicButton").addEventListener("click",()=>{audio.muted=!audio.muted;setPreferences();if(!busy)save();});
    $("effectsButton").addEventListener("click",()=>{oceanEnabled=!oceanEnabled;setPreferences();if(!busy)save();});
    $("downloadButton").addEventListener("click",()=>graphic(null));
    $("backupButton").addEventListener("click",()=>{
        if(state==="completed"&&official()&&!busy)try{MergeResults.backup(data());setMessage("Backup download requested. Keep it private.");}catch(e){setMessage("Backup failed: "+e.message,true);}
    });
    $("restoreButton").addEventListener("click",()=>{if(!active()&&!busy&&!storageConflict)$("backupFile").click();});
    $("backupFile").addEventListener("change",async ()=>{
        const file=$("backupFile").files?.[0];$("backupFile").value="";
        if(!file||active()||busy||storageConflict)return;
        busy=true;updateControls();
        try{
            if(file.size>1024*1024)throw Error("Backup file exceeds the 1 MB limit.");
            const obj=JSON.parse(await file.text());C.readBackup(obj);
            if(!window.confirm("Restore this final-merge backup and replace the current draw in this browser?"))return;
            recoveryRequired=false;restoreData(obj);if(!save())setMessage("Backup recovered in this window; storage could not be updated. Keep the backup.",true);
        }catch(e){setMessage("Restore failed: "+e.message,true);}
        finally{busy=false;updateControls();}
    });
    master.addEventListener("input",clearMapping);
    $("matchButton").addEventListener("click",populateMapping);
    $("useInitialRoster").addEventListener("click",loadInitialRoster);
    $("verifyMapping").addEventListener("change",updateControls);
    document.addEventListener("keydown",e=>{
        if(e.code!=="Space"||!(state==="running"||state==="paused")||e.repeat)return;
        if(e.target instanceof HTMLElement&&(e.target.matches("input,textarea,select,button,a")||e.target.isContentEditable))return;
        e.preventDefault();togglePause();
    });
    document.addEventListener("visibilitychange",()=>{if(document.hidden)pause();});
    document.addEventListener("fullscreenchange",()=>{$("fullscreenButton").textContent=document.fullscreenElement?"Exit Full Screen":"Full Screen";});
    window.addEventListener("storage",e=>{
        if(e.key!==C.KEY&&e.key!==null)return;
        storageConflict=true;setMessage("Merge data changed in another tab. Reopen before editing or exporting.",true);updateControls();
    });
    for(const event of ["loadedmetadata","loadeddata","canplay","durationchange"])audio.addEventListener(event,timerStatus);
    audio.addEventListener("ended",()=>{if(active()&&official())finish();});
    audio.addEventListener("error",()=>{timerStatus();if(active()&&official())finish("Soundtrack failed. Official assignments were saved and can be replayed.",true);});
    audio.addEventListener("waiting",()=>{if(state==="running"){buffering=true;p.classList.add("is-paused");setStatus("BUFFERING");}});
    audio.addEventListener("playing",()=>{if(state==="running"){buffering=false;p.classList.remove("is-paused");setStatus("IN PROGRESS");}});
    // Startup recovery. This stage deliberately never writes to any earlier ceremony key.
    setPreferences();standby();
    try{
        lastSaved=localStorage.getItem(C.KEY);
        if(lastSaved){
            const saved=JSON.parse(lastSaved);
            if(saved.stage!==C.STAGE||saved.version!==1)throw Error("Saved data belongs to a different stage.");
            if(saved.state==="completed")restoreData(saved);
            else if(saved.state==="draft"&&typeof saved.raw==="string"){
                input.value=saved.raw;audio.muted=!!saved.musicMuted;oceanEnabled=saved.oceanEnabled!==false;setPreferences();
                say(rosterFeedback,"Draft roster restored. Validate it before starting.");
            }else throw Error("Unrecognized saved state.");
        }
    }catch(e){
        // Do not silently replace corrupt official data. User may explicitly reset or restore a verified backup.
        if(lastSaved===null)storageAvailable=false;
        setMessage("Could not restore local data: "+e.message+". Restore a private backup or explicitly reset.",true);
        if(lastSaved!==null)recoveryRequired=true;
    }
    timerStatus();updateControls();
})();
