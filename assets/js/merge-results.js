"use strict";

/* Odyssey Survivor — final merge exports, v1.0.0.
   No server calls, external dependencies, or spreadsheet writes. */
const MergeResults = (() => {
    const tribes = [
        { id: "mangopare", name: "Mangopare", color: "#f4a9ed", fill: "#321632" }
    ];
    const title = id => tribes.find(t => t.id === id)?.name;
    const inRosterOrder = entries => [...entries].sort((a,b) => a.originalIndex-b.originalIndex);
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
            "odyssey-final-merge-backup.json");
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

    async function graphic(entries) {
        if(entries.length!==12 || entries.some(e=>e.tribe!=="mangopare")) throw Error("There must be 12 Mangopare assignments.");
        const t=tribes[0],logo=await image(".season-logo"),artwork=await image("#tribe-mangopare .tribe-image");
        const canvas=document.createElement("canvas");canvas.width=1920;canvas.height=1080;
        const ctx=canvas.getContext("2d");if(!ctx)throw Error("Graphic rendering is unavailable.");
        const bg=ctx.createLinearGradient(0,0,1920,1080);
        bg.addColorStop(0,"#061c2c");bg.addColorStop(.52,"#13354a");bg.addColorStop(1,"#290c32");
        ctx.fillStyle=bg;ctx.fillRect(0,0,1920,1080);
        ctx.strokeStyle="#d8b787";ctx.lineWidth=3;ctx.strokeRect(20,20,1880,1040);
        contain(ctx,logo,60,34,360,164);
        text(ctx,"ODYSSEY SURVIVOR",460,68,1360,48,"#f4e3b7","800");
        text(ctx,"NEW ZEALAND — ALL STARS",460,125,1360,30,"#c6dcdf","600");
        text(ctx,"THE CONVERGENCE • FINAL MERGE",460,174,1360,33,"#ffffff","700");
        ctx.fillStyle="#d8b787";ctx.fillRect(56,218,1808,2);
        ctx.fillStyle=t.fill;ctx.fillRect(56,242,1808,738);
        ctx.strokeStyle=t.color;ctx.lineWidth=3;ctx.strokeRect(56,242,1808,738);
        tribeArt(ctx,artwork,76,272,760,620);
        text(ctx,"MANGOPARE",456,935,720,52,t.color,"800","center");
        text(ctx,"12 CASTAWAYS",880,295,900,36,t.color,"800");
        entries.forEach((e,j)=>{
            const y=332+j*51;
            if(j%2===0){ctx.fillStyle="#00000030";ctx.fillRect(860,y,970,50);}
            text(ctx,String(j+1).padStart(2,"0"),880,y+25,65,25,t.color,"700");
            text(ctx,e.name,964,y+25,840,36,"#fff","600");
        });
        text(ctx,"12 CASTAWAYS  •  ONE TRIBE  •  THE INDIVIDUAL GAME BEGINS",960,1022,1750,25,"#c6dcdf","600","center");
        const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error("PNG encoding failed.")),"image/png"));
        download(blob,"odyssey-final-merge-mangopare.png");
    }
    return Object.freeze({tribes,title,inRosterOrder,graphic,backup});
})();
