const fs=require("node:fs");
for(const [key,value] of Object.entries(JSON.parse(fs.readFileSync("/run/arlo/keys.json","utf8"))))process.env[key]=value;
if(process.env.ALGOVERSE_MONGO_AUTH==="1"){
 const password=fs.readFileSync("/run/mongo-app/password","utf8").trim();
 if(!/^[a-f0-9]{64}$/.test(password))throw Error("MongoDB application credential is missing or invalid");
 process.env.MONGO_URI="mongodb://algoverse_arlo:"+password+"@mongodb:27017/LibreChatPOC?authSource=LibreChatPOC";
}
require("/app/algoverse-site.cjs");
