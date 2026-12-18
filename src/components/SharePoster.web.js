import React,{useEffect,useState} from "react";
import {Asset} from "expo-asset";
import {layoutShareCard} from "../utils/share";

function loadBitmap(source) {
  const uri=typeof source==="number" ? Asset.fromModule(source).uri : typeof source==="string" ? source : source?.uri;
  if(!uri) return Promise.resolve(null);
  return new Promise(resolve=>{
    const img=new window.Image();
    const done=value=>{clearTimeout(timeout);img.onload=null;img.onerror=null;resolve(value);};
    const timeout=setTimeout(()=>done(null),7000);
    img.crossOrigin="anonymous";
    img.onload=()=>done(img);
    img.onerror=()=>done(null);
    img.src=uri;
  });
}
async function renderPng(card) {
  const art=layoutShareCard(card);
  const bitmaps=await Promise.all(art.shapes.map(s=>s.type==="image"?loadBitmap(s.source):null));
  const canvas=document.createElement("canvas");
  const scale=1.5;
  canvas.width=art.width*scale;canvas.height=Math.ceil(art.height*scale);
  const ctx=canvas.getContext("2d");
  ctx.scale(scale,scale);
  ctx.fillStyle="white";ctx.fillRect(0,0,art.width,art.height);
  art.shapes.forEach((shape,i)=>{
    const {x,y,w,h,color}=shape;
    ctx.save();
    if(shape.type==="rect"){
      ctx.fillStyle=color;ctx.beginPath();
      if(ctx.roundRect)ctx.roundRect(x,y,w,h,shape.radius);else ctx.rect(x,y,w,h);
      ctx.fill();
    } else if(shape.type==="text"){
      ctx.fillStyle=color;ctx.font=(shape.bold?"bold ":"")+shape.size+"px Arial, sans-serif";
      ctx.textAlign=shape.align;ctx.textBaseline="middle";
      ctx.fillText(shape.line,x+(shape.align==="center"?w/2:shape.align==="right"?w:0),y+h/2,w);
    } else if(bitmaps[i]){
      const img=bitmaps[i];
      const zoom=(shape.fit==="cover"?Math.max:Math.min)(w/img.width,h/img.height);
      const dw=img.width*zoom,dh=img.height*zoom;
      ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();ctx.drawImage(img,x+(w-dw)/2,y+(h-dh)/2,dw,dh);
    } else if(shape.fit==="cover"){
      ctx.fillStyle="#EDF3FB";ctx.fillRect(x,y,w,h);ctx.fillStyle="#526885";ctx.textAlign="center";ctx.font="24px Arial";ctx.fillText("Fotografía no disponible",x+w/2,y+h/2);
    }
    ctx.restore();
  });
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error("PNG")),"image/png"));
}
const button={border:0,borderRadius:10,padding:"12px 18px",background:"#254886",color:"white",fontSize:16,fontWeight:700,cursor:"pointer"};
export default function SharePoster({card}){
  const [ready,setReady]=useState(null),[error,setError]=useState("");
  useEffect(()=>{
    let active=true,url;
    renderPng(card).then(blob=>{
      if(!active)return;
      url=URL.createObjectURL(blob);
      const name="liga-colonia-"+card.kind.toLowerCase().replace(/[^a-z0-9]+/g,"-")+".png";
      const file=new File([blob],name,{type:"image/png"});
      setReady({url,file,canShare:!!navigator.canShare?.({files:[file]})});
    }).catch(()=>active&&setError("No se pudo generar la imagen. Cerrá y volvé a intentarlo."));
    return ()=>{active=false;if(url)URL.revokeObjectURL(url);};
  },[card]);
  async function share(){
    try {await navigator.share({files:[ready.file],title:card.title});}
    catch(e){if(e.name!=="AbortError")setError("El dispositivo no pudo compartir el archivo. Podés descargar la imagen.");}
  }
  return <div style={{display:"grid",gap:10,fontFamily:"system-ui",color:"#183968"}}>
    {ready && <><div style={{display:"flex",gap:12,alignItems:"center",flexWrap:"wrap"}}>
      {ready.canShare && <button style={button} onClick={share}>Compartir PNG</button>}
      <a style={ready.canShare?{color:"#254886",fontWeight:700}:{...button,textDecoration:"none"}} href={ready.url} download={ready.file.name}>Descargar imagen</a>
    </div><img alt={"Imagen para compartir de "+card.title} src={ready.url} style={{width:"100%",height:"auto",borderRadius:10,border:"1px solid #d8e2ed",boxSizing:"border-box"}}/></>}
    {!ready&&!error && <div role="status">Preparando imagen…</div>}
    {error && <div role="alert">{error}</div>}
  </div>;
}
