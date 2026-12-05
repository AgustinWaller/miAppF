export function scorerRanking(matches, players) {
  const byId=new Map(players.map(p=>[String(p.id),p])), totals=new Map();
  matches.forEach(m=>{if(!m.hasResult)return;(m.eventos||[]).forEach(e=>{
    if(!String(e.tipo||e.type||"").toLowerCase().includes("gol")||e.autogol===true)return;
    const p=byId.get(String(e.jugadorId||e.playerId||"")); if(!p)return;
    const team=String(p.teamId||"").trim().toLowerCase(), home=String(m.localId||"").trim().toLowerCase(), away=String(m.visitanteId||"").trim().toLowerCase();
    if(e.golLocal&&e.golVisitante||e.golLocal&&team!==home||e.golVisitante&&team!==away||!e.golLocal&&!e.golVisitante&&team!==home&&team!==away)return;
    totals.set(p.id,(totals.get(p.id)||0)+1);
  });});
  return [...totals].map(([id,goles])=>({...byId.get(id),goles})).sort((a,b)=>b.goles-a.goles||a.name.localeCompare(b.name));
}
