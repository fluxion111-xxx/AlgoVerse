const fs = require("node:fs");
const database = db.getSiblingDB("LibreChatPOC");
let anonymousDenied = false;
try {
  database.runCommand({ find: "users", filter: {}, limit: 1 });
} catch (error) {
  anonymousDenied = error.code === 13;
}
if (!anonymousDenied) quit(1);
let authenticated = false;
try {
  database.auth("algoverse_arlo", fs.readFileSync("/run/mongo-app/password", "utf8").trim());
  authenticated = database.runCommand({ find: "users", filter: {}, limit: 1 }).ok === 1;
} catch { /* Stay unhealthy until authenticated reads work. */ }
quit(authenticated ? 0 : 1);
