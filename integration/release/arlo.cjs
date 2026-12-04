const fs=require("node:fs");
for(const [key,value] of Object.entries(JSON.parse(fs.readFileSync("/run/arlo/keys.json","utf8"))))process.env[key]=value;
require("/app/algoverse-site.cjs");
