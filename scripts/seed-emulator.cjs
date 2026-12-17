process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:18531';
const {initializeApp}=require('firebase-admin/app');
initializeApp({projectId:'demo-final'});const db=require('firebase-admin/firestore').getFirestore();
(async()=>{
const cleared=await fetch('http://127.0.0.1:18531/emulator/v1/projects/demo-final/databases/(default)/documents',{method:'DELETE'});
if(!cleared.ok)throw Error("Error de emulador");
const batch=db.batch();
for(const [id,role] of [['admin-fixture','admin'],['corresponsal','corresponsal'],['hincha','usuario']])batch.set(db.doc('profiles/'+id),{displayName:id,role});
batch.set(db.doc('seasons/2027'),{year:2027,previous:{A:'sancarlos',B:'progreso',copa:'juventud'},revision:0,groups:{},crosses:{},seeds:{}});
const teams=['juventud','sancarlos','progreso','elgeneral','horqueta','artesano','maracana','penarol','semillero','sarandi','sanpedro','huracan','central','elparque','barriosur','nacional'];
teams.forEach((t,i)=>{const divisionId=i<8?'A':'B';batch.set(db.doc('teams/'+t),{name:({horqueta:"Horqueta Wanderers",penarol:"Peñarol",sancarlos:"San Carlos",elgeneral:"El General",sanpedro:"San Pedro",barriosur:"Barrio Sur",elparque:"El Parque",sarandi:"Sarandí",huracan:"Huracán"})[t]||t[0].toUpperCase()+t.slice(1),divisionId});batch.set(db.doc('players/'+t),{teamId:t,divisionId,name:"Jugador "+t})});
await batch.commit(); console.log('OK emulator only');
})().catch(e=>{console.error(e);process.exitCode=1});
