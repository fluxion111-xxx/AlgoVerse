const fs=require("node:fs"),crypto=require("node:crypto");
function create(file, value){if(fs.existsSync(file))return;
 const temp=file+"-"+crypto.randomUUID();fs.writeFileSync(temp,value,{mode:0o444});
 try{fs.linkSync(temp,file);}catch(e){if(e.code!=="EEXIST")throw e;}finally{fs.unlinkSync(temp);}
}
create("/run/arlo/keys.json",JSON.stringify(Object.fromEntries([["CREDS_KEY",32],["CREDS_IV",16],["JWT_SECRET",48],["JWT_REFRESH_SECRET",48]].map(([name,n])=>[name,crypto.randomBytes(n).toString("hex")]))));
create("/run/bridge/token",crypto.randomBytes(32).toString("hex"));
for(const role of ["admin","reader"])create("/run/"+role+"/password",crypto.randomBytes(32).toString("hex"));
if(process.env.ALGOVERSE_MONGO_AUTH==="1"){
 for(const role of ["mongo-admin","mongo-app"])create("/run/"+role+"/password",crypto.randomBytes(32).toString("hex"));
}
