"use strict";

/* Odyssey Survivor — initial selection exports, v1.0.0.
   No server calls, external dependencies, or spreadsheet writes. */
const CeremonyResults = (() => {
    const tribes = [
        { id: "kararea", name: "Kararea", color: "#a5e45d", fill: "#183d24" },
        { id: "whai", name: "Whai", color: "#f5e878", fill: "#593b18" },
        { id: "puru", name: "Puru", color: "#f39764", fill: "#542f2b" }
    ];
    const title = id => tribes.find(t => t.id === id)?.name;
    const inRosterOrder = entries => [...entries].sort((a,b) => a.originalIndex-b.originalIndex);
    const sheetText = entries => inRosterOrder(entries).map(e => {
        const tribe = title(e.tribe);
        if (!tribe) throw Error("Unknown tribe.");
        return tribe + "\t" + tribe;
    }).join("\n");

    function download(blob, filename) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
    }

    function backup(data) {
        download(new Blob([JSON.stringify(data, null, 2)], {type:"application/json"}),
            "odyssey-initial-tribes-backup.json");
    }

    async function image(selector) {
        const img = document.querySelector(selector);
        if (!img) throw Error("A required logo is missing.");
        await img.decode();
        if (!img.naturalWidth) throw Error("Unable to load artwork: " + img.alt);
        return img;
    }

    function contain(ctx, img, x, y, w, h) {
        const scale = Math.min(w / img.naturalWidth, h / img.naturalHeight);
        const iw = img.naturalWidth * scale, ih = img.naturalHeight * scale;
        ctx.drawImage(img, x+(w-iw)/2, y+(h-ih)/2, iw, ih);
    }

    // Source tribe buffs repeat their artwork vertically. Use the first complete
    // logo/name motif, not a tiny rendering of the entire repeated pattern.
    function tribeArt(ctx, img, x, y, w, h) {
        const sh = img.naturalHeight * 0.39;
        ctx.save();
        ctx.beginPath(); ctx.rect(x,y,w,h); ctx.clip();
        const cover = Math.max(w / img.naturalWidth, h / sh);
        ctx.globalAlpha = 0.26;
        ctx.drawImage(img,0,0,img.naturalWidth,sh,x+(w-img.naturalWidth*cover)/2,y+(h-sh*cover)/2,img.naturalWidth*cover,sh*cover);
        ctx.globalAlpha = 1;
        const scale = Math.min(w / img.naturalWidth, h / sh);
        ctx.drawImage(img,0,0,img.naturalWidth,sh,x+(w-img.naturalWidth*scale)/2,y+(h-sh*scale)/2,img.naturalWidth*scale,sh*scale);
        ctx.restore();
    }

    function text(ctx, value, x, y, width, size, color, weight="600", align="left") {
        ctx.fillStyle = color;
        ctx.textAlign = align;
        ctx.textBaseline = "middle";
        const font = n => weight + " " + n + "px Arial, sans-serif";
        ctx.font = font(size);
        while (ctx.measureText(value).width > width && size > 12) ctx.font = font(--size);
        ctx.fillText(value, x, y, width);
    }

    async function graphic(entries, tribeId = null) {
        if (entries.length !== 30) throw Error("There must be 30 final assignments.");
        const selected = tribeId ? tribes.filter(t => t.id === tribeId) : tribes;
        if (!selected.length) throw Error("Invalid tribe.");
        const logo = await image(".season-logo");
        const artwork = await Promise.all(selected.map(t => image("#tribe-"+t.id+" .tribe-image")));
        const canvas = document.createElement("canvas");
        canvas.width=1920; canvas.height=1080;
        const ctx=canvas.getContext("2d");
        if (!ctx) throw Error("Graphic rendering is unavailable.");
        const bg=ctx.createLinearGradient(0,0,1920,1080);
        bg.addColorStop(0,"#061a15"); bg.addColorStop(.55,"#142a20"); bg.addColorStop(1,"#050c0a");
        ctx.fillStyle=bg; ctx.fillRect(0,0,1920,1080);
        ctx.strokeStyle="#bca064"; ctx.lineWidth=3; ctx.strokeRect(20,20,1880,1040);
        contain(ctx,logo,60,34,360,164);
        text(ctx,"ODYSSEY SURVIVOR",460,68,1360,48,"#f4e3b7","800");
        text(ctx,"NEW ZEALAND — ALL STARS",460,125,1360,30,"#c9b884","600");
        text(ctx,tribeId ? title(tribeId).toUpperCase()+" TRIBE" : "INITIAL TRIBE SELECTION • OFFICIAL RESULTS",
            460,174,1360,33,"#ffffff","700");
        ctx.fillStyle="#bca064"; ctx.fillRect(56,218,1808,2);
        if (!tribeId) {
            selected.forEach((t,i)=>{
                const x=56+i*612,w=584,y=242,h=738;
                ctx.fillStyle=t.fill; ctx.fillRect(x,y,w,h);
                ctx.strokeStyle=t.color; ctx.lineWidth=2; ctx.strokeRect(x,y,w,h);
                tribeArt(ctx,artwork[i],x+16,y+14,w-32,208);
                text(ctx,t.name.toUpperCase(),x+w/2,y+253,w-30,42,t.color,"800","center");
                text(ctx,"10 CASTAWAYS",x+w/2,y+295,w-30,24,"#ddd8c8","600","center");
                const members=entries.filter(e=>e.tribe===t.id);
                if(members.length!==10) throw Error("Invalid tribe size.");
                members.forEach((e,j)=>{
                    const rowY=y+326+j*39;
                    if(j%2===0){ctx.fillStyle="#00000028";ctx.fillRect(x+12,rowY,w-24,38);}
                    text(ctx,String(j+1).padStart(2,"0"),x+26,rowY+19,40,22,t.color,"700");
                    text(ctx,e.name,x+86,rowY+19,w-112,29,"#fff","600");
                });
            });
        } else {
            const t=selected[0], members=entries.filter(e=>e.tribe===t.id);
            if(members.length!==10) throw Error("Invalid tribe size.");
            ctx.fillStyle=t.fill;ctx.fillRect(56,242,1808,738);
            ctx.strokeStyle=t.color;ctx.lineWidth=3;ctx.strokeRect(56,242,1808,738);
            tribeArt(ctx,artwork[0],76,272,770,620);
            text(ctx,t.name.toUpperCase(),461,935,720,52,t.color,"800","center");
            text(ctx,"10 CASTAWAYS",900,295,900,36,t.color,"800");
            members.forEach((e,j)=>{
                const rowY=338+j*61;
                if(j%2===0){ctx.fillStyle="#00000030";ctx.fillRect(880,rowY,948,60);}
                text(ctx,String(j+1).padStart(2,"0"),902,rowY+30,65,30,t.color,"700");
                text(ctx,e.name,992,rowY+30,804,44,"#fff","600");
            });
        }
        text(ctx,"30 CASTAWAYS  •  THREE TRIBES  •  ONE SURVIVOR",960,1022,1750,25,"#c9b884","600","center");
        const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error("PNG encoding failed.")),"image/png"));
        download(blob, "odyssey-initial-"+(tribeId || "all-tribes")+".png");
    }
    return Object.freeze({tribes, title, inRosterOrder, sheetText, graphic, backup});
})();
