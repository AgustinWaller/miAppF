import test from "node:test";
import assert from "node:assert/strict";
import {prepareFixtures,scheduleFields} from "../src/utils/fixture.js";
import {YEAR, SERIES, ORDER, seasonPlan, definition, tieBreak, winner, validGroups, validCrosses} from "../src/utils/season.js";

const config = {year:YEAR,previous:{A:"sancarlos",B:"progreso",copa:"juventud"},groups:{},crosses:{},seeds:{}};
const teams = Array.from({length:16},(_,i)=>({id:"t"+i,name:"Equipo "+i,divisionId:i<8?"A":"B"}));
const played = (data,a,b) => ({...data,id:data.slot || data.id,hasResult:true,golesLocal:a,golesVisitante:b});
test("Pretemporada sin partidos, supercopa prevista y Recopa sin participantes",()=>{
  const p=seasonPlan(config,teams,[]);
  assert.deepEqual(ORDER,["supercopa","copa","apertura","clausura","finales","recopa"]);
  assert.equal(p.slots.length,1);
  assert.deepEqual([p.slots[0].localId,p.slots[0].visitanteId],["juventud","sancarlos"]);
  assert.ok(Object.values(p.status).every(v=>v==="Pendiente"));
  assert.equal(p.divisions.A.anual,undefined);
});
test("Fecha, hora, cancha y número independiente por torneo",()=>{
  const draft={competition:"apertura",division:"A",round:1,day:"28/02/2027",time:"17:15",venue:" Parque ",teams,matches:[],games:[{localId:"t0",visitanteId:"t1"}]};
  const [a]=prepareFixtures(draft);
  assert.equal(a.data.venue,"Parque");
  assert.equal(a.data.dateIso,"2027-02-28");
  assert.throws(()=>prepareFixtures({...draft,matches:[a.data]}));
  assert.notEqual(a.id,prepareFixtures({...draft,competition:"clausura",matches:[a.data]})[0].id);
  for(const invalid of [["29/02/2027","18:15","Parque"],["28/02/2027","24:30","Parque"],["28/02/2027","18:15","  "],["","18:15","Parque"]]) assert.throws(()=>scheduleFields(...invalid));
});
test("Ventaja del mejor ubicado, alargue y penales separados del marcador",()=>{
  const game={localId:"a",visitanteId:"b",competition:"apertura",stage:"final"};
  assert.equal(winner(played({...game,advantage:"b"},1,1)),"b");
  assert.equal(winner(played({...game,advantage:"b",enJuego:true},1,1)),null);
  assert.throws(()=>tieBreak(game,1,1,false,false,[5,4]));
  assert.throws(()=>tieBreak(game,1,1,false,true,[4,4]));
  const result=played({...game,...tieBreak(game,1,1,false,true,["3","4"])},1,1);
  assert.equal(winner(result),"b");assert.equal(result.golesLocal,1);
  assert.equal(winner(played({...game,...tieBreak(game,2,1,false,true,[])},2,1)),"a");
});
test("Definición de uno, dos y tres campeones diferentes",()=>{
  for (const [ap,cl,an,wins,expected] of [
    ["a","a","a",[],"a"],["a","b","a",["a"],"a"],["a","b","b",["b"],"b"],
    ["a","b","c",["a","c"],"c"],["a","b","c",["a","a"],"a"],
    ["a","b","a",["b","b","b"],"b"],["a","b","a",["b","a"],"a"],
    ["a","b","a",["b","b","a"],"a"],["a","a","b",["b","b"],"b"],["a","a","b",["a"],"a"],
    ["a","b","a",["b","b",null],null],
  ]) {
    let n=0;
    const result=definition(ap,cl,an,(key,label,a,b)=>{assert.notEqual(a,b);return wins[n++];});
    assert.equal(result,expected);assert.equal(n,wins.length);
  }
});
test("Series de cuatro, seis partidos por serie, sin cruces internos ni segundos repetidos",()=>{
  const groups=Object.fromEntries(SERIES.map((g,i)=>[g,teams.slice(4*i,4*i+4).map(t=>t.id)]));
  const crosses={A:"B",B:"A",C:"D",D:"C"};
  assert.ok(validGroups(groups,teams));assert.ok(!validGroups({...groups,D:groups.A},teams));
  assert.ok(validCrosses(crosses));assert.ok(!validCrosses({...crosses,A:"A"}));assert.ok(!validCrosses({...crosses,A:"D"}));
  const cfg={...config,groups,crosses};
  let p=seasonPlan(cfg,teams,[]);
  const games=p.slots.filter(s=>s.stage==="group").map(s=>played(s,Number(s.localId.slice(1))<Number(s.visitanteId.slice(1))?1:0,0));
  assert.equal(games.length,24);
  for(const game of games) if(!game.golesLocal) game.golesVisitante=1;
  p=seasonPlan(cfg,teams,games);
  assert.equal(p.slots.filter(s=>s.stage==="quarter").length,4);
  assert.deepEqual(p.slots.filter(s=>s.stage==="quarter").map(s=>[s.localId,s.visitanteId]),[["t0","t5"],["t4","t1"],["t8","t13"],["t12","t9"]]);
  for(const stage of ["quarter","semi","final"]) {
    games.push(...p.slots.filter(s=>s.competition==="copa" && s.stage===stage).map(s=>played(s,1,0)));
    p=seasonPlan(cfg,teams,games);
  }
  assert.equal(p.champions.copa,"t0");
  assert.equal(p.tables.anualA.rows[0].pts,0);
});
test("A y B completas, clasificación, correcciones, final neutral y Recopa de la temporada",()=>{
  const games=[];
  for(const d of ["A","B"]) for(const competition of ["apertura","clausura"]) {
    const div=teams.filter(t=>t.divisionId===d);
    for(let i=0;i<div.length;i++) for(let j=i+1;j<div.length;j++) games.push(played({season:YEAR,id:d+competition+i+j,competition,stage:"regular",divisionId:d,localId:div[i].id,visitanteId:div[j].id},2,0));
  }
  let p=seasonPlan(config,teams,games);
  assert.equal(p.tables.anualA.rows[0].pts,42);
  assert.deepEqual(p.slots.filter(s=>s.divisionId==="A" && s.competition==="apertura").map(s=>[s.localId,s.visitanteId]),[["t0","t3"],["t1","t2"]]);
  games.push(...p.slots.filter(s=>s.stage==="semi").map(s=>played(s,0,0)));
  p=seasonPlan(config,teams,games);
  assert.equal(p.slots.filter(s=>s.neutral).length,4);
  games.push(...p.slots.filter(s=>s.neutral).map(s=>played(s,1,0)));
  p=seasonPlan(config,teams,games);
  assert.equal(p.divisions.A.finales,"t0");assert.equal(p.divisions.B.finales,"t8");
  assert.equal(p.tables.anualA.rows[0].pts,42);
  const recopa=p.slots.find(s=>s.competition==="recopa");
  assert.deepEqual([recopa.localId,recopa.visitanteId],["t0","t8"]);
  games[0].enJuego=true;
  p=seasonPlan(config,teams,games);
  assert.ok(p.conflicts.length>0);assert.equal(p.divisions.A.finales,null);
});
test("Un empate en puntos requiere confirmación y se invalida al corregir",()=>{
  const games=[];
  for(let i=0;i<8;i+=2)games.push(played({season:YEAR,id:"m"+i,competition:"apertura",stage:"regular",divisionId:"A",localId:"t"+i,visitanteId:"t"+(i+1)},0,0));
  const early=seasonPlan(config,teams,games).tables.aperturaA;
  assert.equal(early.ready,false);
  const forced={...config,seeds:{aperturaA:{order:early.rows.map(t=>t.teamId),signature:early.signature}}};
  assert.deepEqual(seasonPlan(forced,teams,games).tables.aperturaA.top,[]);
  for(let i=0;i<8;i++)for(let j=i+1;j<8;j++){
    if(i%2===0 && j===i+1)continue;
    games.push(played({season:YEAR,id:"m"+i+j,competition:"apertura",stage:"regular",divisionId:"A",localId:"t"+i,visitanteId:"t"+j},0,0));
  }
  const table=seasonPlan(config,teams,games).tables.aperturaA;
  assert.equal(table.ready,true);
  assert.ok(!table.confirmed);assert.deepEqual(table.top,[]);
  const cfg={...config,seeds:{aperturaA:{order:table.rows.map(t=>t.teamId).reverse(),signature:table.signature}}};
  assert.equal(seasonPlan(cfg,teams,games).tables.aperturaA.top[0],"t7");
  games[0].golesLocal=1;
  assert.ok(!seasonPlan(cfg,teams,games).tables.aperturaA.confirmed);
});

import {demoSeason,demoRound} from "../src/data/demoLeague.js";
test("Demo de A y B aislada, con goles y votación solo al finalizar",()=>{
  for (const d of ["A","B"]) {
    const first=demoRound(d,{goals:[true,false,true]});
    assert.equal(first.match.golesLocal,2);
    assert.equal(first.match.golesVisitante,1);
    assert.equal(first.polls.length,6);
    const vote=first.match.localId+"-p0";
    const closed=demoRound(d,{goals:[true],closed:true,vote});
    assert.equal(closed.votesByPoll[closed.polls.at(-1).id].at(-1).jugadorId,vote);
    assert.equal(demoRound(d,{}).match.golesLocal,0);
  }
  const {plan}=demoSeason();
  assert.ok(plan.champions.recopa);
  assert.ok(plan.champions.copa);
  assert.ok(plan.slots.every(s=>s.match && !s.conflict));
});
