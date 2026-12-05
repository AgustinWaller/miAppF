import {collection,doc,getDoc,getDocs,runTransaction,serverTimestamp} from "firebase/firestore";
import {db} from "./firebase";

export async function getTeamFavorites(teams) {
  const rows=await Promise.all(teams.map(async team=>{
    const snap=await getDocs(collection(db,"teamFavorites",team.id,"votes"));
    return {teamId:team.id,count:snap.size};
  }));
  return rows.sort((a,b)=>b.count-a.count);
}
export async function getFavoriteTeam(userId) {
  const snap=await getDoc(doc(db,"favoriteSelections",userId));
  return snap.exists()?snap.data().teamId:null;
}
export async function setTeamFavorite({teamId,userId,divisionId,favorite}) {
  const choice=doc(db,"favoriteSelections",userId);
  const vote=doc(db,"teamFavorites",teamId,"votes",userId);
  await runTransaction(db,async tx=>{
    const current=await tx.get(choice);
    if(favorite && current.exists() && current.data().teamId===teamId)return;
    if(favorite && current.exists() && current.data().teamId!==teamId) {
      tx.delete(doc(db,"teamFavorites",current.data().teamId,"votes",userId));
    }
    if(favorite){tx.set(choice,{teamId,divisionId});tx.set(vote,{userId,teamId,divisionId,createdAt:serverTimestamp()});}
    else {if(current.exists()&&current.data().teamId===teamId)tx.delete(choice);tx.delete(vote);}
  });
}
