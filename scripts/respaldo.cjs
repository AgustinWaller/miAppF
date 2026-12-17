// Called from respaldo.ps1. Only encrypted archives are written to disk.
const { initializeApp, applicationDefault } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { getAuth } = require('firebase-admin/auth');
const { getStorage } = require('firebase-admin/storage');
const { gzipSync } = require('node:zlib');
const projectId = 'miappf-2d9c0';
async function backup() {
  if (process.stdout.isTTY || process.env.LIGA_CIFRAR !== 'DPAPI') throw Error('Usá respaldo.ps1');
  initializeApp({credential: applicationDefault(), projectId, storageBucket: projectId+'.firebasestorage.app'});
  const db = getFirestore(), documents = {}, users = [], files = [];
  const groups = new Set(['votes','messages','totals']);
  for (const ref of await db.listCollections()) groups.add(ref.id);
  for (const group of groups) {
    for (const d of (await db.collectionGroup(group).get()).docs) {
      documents[d.ref.path] = d.data();
    }
  }
  let token;
  do {
    const page = await getAuth().listUsers(1000,token);
    for (const {uid,email,emailVerified,disabled,displayName,photoURL,metadata} of page.users)
      users.push({uid,email,emailVerified,disabled,displayName,photoURL,metadata});
    token = page.pageToken;
  } while(token);
  const [objects] = await getStorage().bucket().getFiles();
  for (const file of objects) {
    const [data] = await file.download();
    files.push({path:file.name, type:file.metadata.contentType, base64:data.toString('base64')});
  }
  if (!documents['seasons/2027'] || !users.length) throw Error('Copia incompleta');
  const result = {schema:1,projectId,date:new Date(),documents,users,files};
  console.error(Object.keys(documents).length+' documentos, '+users.length+' usuarios, '+files.length+' archivos');
  process.stdout.write(gzipSync(JSON.stringify(result)).toString('base64'));
}
backup().catch(e=>{console.error('No se pudo respaldar',e.code || e.name);process.exitCode=1;});
