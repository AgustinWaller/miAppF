import { TEAMS_MAP } from "../data/teamsMap";

export const leagueCrest = require("../../assets/escudo-liga-colonia.png");
export const shareWidth = 720;
export const leagueName = "Liga de Fútbol de Colonia";

export function newsCard(news) {
  const body = String(news.body || news.descripcion || "").trim();
  const preview = Array.from(body);
  return {
    kind:"Noticias", title:news.title || news.titulo || "Noticia",
    meta:[news.teamName || TEAMS_MAP[news.teamId] || news.team, news.dateIso || news.date_iso].filter(Boolean).join(" · "),
    photo:news.imageUrl || news.image_url || news.imageURL,
    body:preview.length>440 ? preview.slice(0,439).join("").trimEnd()+"…" : body,
  };
}

// Both renderers use the same line breaks and drawing coordinates.
function lineWidth(text, size, bold) {
  let units=0;
  for (const letter of text) {
    if (" ilIjt.,:;!'|".includes(letter)) units+=0.32;
    else if ("mMwW@%".includes(letter)) units+=0.94;
    else units+=/[A-ZÁÉÍÓÚÑ0-9]/.test(letter) ? 0.72 : 0.59;
  }
  return units*size*(bold?1.05:1);
}

function wrap(text, width, size, bold) {
  const lines=[];
  let line="";
  for (const word of String(text || "").split(/\s+/).filter(Boolean)) {
    if(line && lineWidth(line+" "+word,size,bold)>width){lines.push(line);line="";}
    for (const letter of (line?" ":"")+word) {
      if(line && lineWidth(line+letter,size,bold)>width){lines.push(line);line="";}
      line+=letter;
    }
  }
  if(line) lines.push(line);
  return lines;
}

export function layoutShareCard(card) {
  const width=shareWidth, margin=40, inner=width-2*margin, shapes=[];
  const rect=(x,y,w,h,color,radius=0)=>shapes.push({type:"rect",x,y,w,h,color,radius});
  const image=(source,x,y,w,h,fit="contain")=>shapes.push({type:"image",source,x,y,w,h,fit});
  function text(value,x,y,w,size,color,bold=false,align="left") {
    const lineHeight=Math.ceil(size*1.35);
    for(const line of wrap(value,w,size,bold)){
      shapes.push({type:"text",line,x,y,w,h:lineHeight,size,color,bold,align});
      y+=lineHeight;
    }
    return y;
  }
  const ink="#162E57", navy="#183968", blue="#315CA4", muted="#526885";
  rect(0,0,width,112,navy);
  rect(margin,23,64,66,"#FFFFFF",12);
  image(leagueCrest,margin+9,29,46,53);
  text(leagueName,122,36,560,31,"#FFFFFF",true);
  let y=text(card.kind.toUpperCase(),margin,146,inner,21,blue,true)+10;
  y=text(card.title,margin,y,inner,38,ink,true)+10;
  if(card.meta) y=text(card.meta,margin,y,inner,23,muted)+16;
  if(card.teams){
    const centers=[155,565];
    card.teams.forEach((team,index)=>image(team.logo,centers[index]-49,y+14,98,98));
    const end=card.teams.map((team,i)=>text(team.name,centers[i]-112,y+122,224,27,ink,true,"center"));
    text(card.score,255,y+37,210,48,navy,true,"center");
    y=Math.max(...end)+20;
  }
  if(card.photo){image({uri:card.photo},margin,y,inner,300,"cover");y+=316;}
  if(card.body) y=text(card.body,margin,y+4,inner,25,ink)+18;
  for(const [index,row] of (card.rows || []).entries()){
    const top=y;
    const leftWidth=row.extra?inner*0.59:inner-62;
    const lines=Math.max(wrap(row.label,leftWidth,24,true).length,wrap(row.extra,inner*0.29,21,false).length,1);
    const detailY=lines*33+16;
    const detailWidth=inner-70;
    const detailHeight=wrap(row.detail,detailWidth,17,false).length*23;
    const height=Math.max(66,detailY+detailHeight+10);
    rect(margin,top,inner,height,index%2===0?"#E9F1FC":"#F7FAFE",8);
    text(String(index+1),margin+10,top+15,40,23,blue,true,"center");
    text(row.label,margin+58,top+13,leftWidth,24,ink,true);
    if(row.extra) text(row.extra,width-margin-inner*0.29-10,top+15,inner*0.29,21,muted,false,"right");
    if(row.detail) text(row.detail,margin+58,top+detailY,detailWidth,17,muted);
    y+=height+3;
  }
  y+=20;
  rect(margin,y,inner,2,"#CFDDF0");
  y=text("App de la Liga de Fútbol de Colonia",margin,y+14,inner,20,muted)+24;
  return {width,height:y,shapes};
}
