/* LONGER TERM PLANS
 * forum page
 * user generated ads
 * chat ui rework w/ embedding support
 * voice chat support
 *    would need to host my own webrtc though
 * ------
 * finish gambling ring (roulette, poker, etc.), and abstract away everything possible from blackjack like cards and turns w/ a gameinstance
 *      create a scratch clone to make and share multiplayer card games
 * -----
 * visual update on things like ui elements and upscale things like the bg
 * refactor all clientside js to not make 1000000 requests and also look nicer w switches and classes
 * more user to user interaction (friends, etc)
 * make the snail races be the same for every viewer (sync up start times)
 * meowl shrine
 * finish webring
 * make an actual dev portfolio on professional.thebadlorax.dev
 *      maybe the website itself is the portfolio in a way, but def have this for my resume and stuff
 * ------
 * improve website hosting experience (neocities)
 * newspaper 
 * FISHING MULTIPLAYER GAME
 *      folded into normal game
 * ------
 * board game multiplayer engine
 *      allow making your own board games
 * --------
 * mini projects page
 *    pet ownership simulation
 *        pet playdates
 *        superautopets battles (permadeath)
 *    garden simulation
 *        maybe fold pet ownership and garden into a life simulation
 * -------
 * make a toggle to make protected folders public but immutable
 *    also if you have the url protected is useless
 * -------
 * urls to add protected folders to your file browser (webdav impl)
 * write about me
 *    maybe redo the home screen so that all that is in a personal page
 * ------
 * create custom file editors/viewers for types like .txt & .mp4
 *    maybe make these seperate tools and then have like a /editor?src=api.thebadlorax.dev/...
 * -----
 * refactor api code
 * port desktop app to windows & linux + autoupdater
 * sign in w/ google
*/

import { Glob, $, type ServerWebSocket } from "bun";
import { resolve } from 'node:path';

import { generateRandomString, clamp, getSubdomain, streamToBlob, asciiToHex } from "./backend/utils";
import { deleteFile, renameFile } from "./backend/file";
import { Database } from "./backend/db"
import { CasinoWizard, Deck } from "./backend/games";
import { corsResponse, CORS_HEADERS } from "./backend/connectivity";
import { ChatWizard, type message } from "./backend/chat";
import { CacheWizard } from "./backend/cache";
import { LogWizard } from "./backend/logging";
import { AuthorizationWizard, userToJSON } from "./backend/auth";
import { TimeWizard } from "./backend/time";
import { GameWizard } from "./backend/game";
import { MusicWizard } from "./backend/music";
import { MMOWizard } from "./backend/mmo";
import { PollWizard, type Vote } from "./backend/polls";

// PUZZLE STUFF
type Rule =
    | { type: "line"; text: string }
    | { type: "optional"; text: string }
    | { type: "unorderedPair"; lines: [string, string] };

const poem: Rule[] = [
    {
      type: "unorderedPair",
      lines: ["Nothing is real", "Belief is key"]
    },
    { type: "line", text: "Don't forget the code" },
    { type: "line", text: "There's always meaning" },
    { type: "line", text: "It's not always a clue" },
    { type: "line", text: "And it's not always this easy" },
    { type: "line", text: "Fight to learn" },
    { type: "line", text: "The truth of the matter" },
    { type: "line", text: "It's better than" },
    { type: "line", text: "Living a lie" },
    { type: "line", text: "IT'S NOT" },
    { type: "optional", text: "It is" },
    { type: "optional", text: "It is" },
    { type: "optional", text: "It is" },
    { type: "line", text: "ART" },
    { type: "line", text: "OR IS IT?" },
    { type: "line", text: "A square is not fit" },
    { type: "line", text: "To shape a painting" },
    { type: "line", text: "Just an imitation of your elders" },
    { type: "line", text: "LOST" },
    { type: "line", text: "you seek to outdo" },
    { type: "line", text: "but without meaning to" },
    { type: "line", text: "you replace" },
    { type: "line", text: "Seemingly impossible tasks;" },
    { type: "line", text: "Don't fall into nihilism" },
    { type: "line", text: "don't fall into a spiral" },
    { type: "line", text: "geometry is scary" },
];

function normalize(s: string) {
  return s
      .normalize("NFKD")               // separate accented characters
      .replace(/[\u0300-\u036f]/g, "") // accent marks
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, "")     // punctuation
      .replace(/\s+/g, " ")            // whitespace
      .trim();
}

export function validatePoem(input: string): boolean {
  const lines = input
    .split(/\r?\n/)
    .map(normalize)
    .filter(line => line.length > 0);

  let i = 0;

  for (const rule of poem) {
      if (rule.type === "line") {
          if (i >= lines.length) return false; if (lines[i] !== normalize(rule.text)) return false; i++;
      }

      else if (rule.type === "optional") { if (i < lines.length && lines[i] === normalize(rule.text)) { i++; } }

      else if (rule.type === "unorderedPair") {
        if (i + 1 >= lines.length) return false;
    
        const a = normalize(rule.lines[0]);
        const b = normalize(rule.lines[1]);
    
        const first = lines[i];
        const second = lines[i + 1];
    
        if (!((first === a && second === b) || (first === b && second === a))) {
            return false;
        }
        i += 2;
    }
  }
  return i === lines.length;
}

let log = new LogWizard();
await log.init();
log.log("starting server :3", "SERVER")
const db = new Database("database.json");
await db.init();
const auth = new AuthorizationWizard(db);
await auth.init();
const cache = new CacheWizard();
cache.addRoot("src/res")
cache.addRoot("src/pages")
const chat = new ChatWizard(db);
const time = new TimeWizard();
const game = new GameWizard(db);
await game.init();
const casino = new CasinoWizard(db);
const music = new MusicWizard(db);
const mmo = new MMOWizard(db);
const poll = new PollWizard(db);
await poll.init();

let news: any = undefined;
const reset_news = async () => {
  news = await db.fetch("news") || 
  ["no news", "no news", "no news", "no news", "no news", "no news", "no news", "no news", "no news", "no news"];
}; await reset_news();

let disabled_features = await db.fetch("disabled_features") || [];

// TODO: move these to different files/structures
async function serveStaticIfAllowed(url: string) {
  if(url.includes("/res/")) url = url.replace("/res", "");
  for (const root of cache.getRoots()) {
    const resolvedPath = resolve(root, "." + url);

    if (!resolvedPath.startsWith(root)) continue;

    if (cache.fileInCache(resolvedPath)) {
      const cached = cache.getCachedFile(resolvedPath)!;
      return corsResponse(cached.content, {
        headers: {
          "Content-Type": cached.type,
          "Cache-Control": "public, max-age=3600", 
          "Last-Modified": cached.lastModified,
          "ETag": cached.etag,
        },
      });
    }

    const file = Bun.file(resolvedPath);
    if (await file.exists()) {
      const stats = await file.stat();
      const content = new Uint8Array(await file.arrayBuffer());
      const lastModified = stats.mtime.toUTCString();
      const etag = `${file.size}-${Date.parse(lastModified)}`;
      const type = file.type || "application/octet-stream";

      cache.addToCache(resolvedPath, { content, type, etag, lastModified });

      return corsResponse(content, {
        headers: {
          "Content-Type": type,
          "Cache-Control": "public, max-age=3600",
          "Last-Modified": lastModified,
          "ETag": etag,
        },
      });
    }
  }
  return null;
}
async function directoryIsProtected(directory: string) {
  let is_protected = await db.fetch(directory);
  return is_protected;
}
let visitor_count = parseInt(await db.fetch("visitors")) || 0;
let websockets = new Array();
let voice_websockets = new Array();
const clientIds = new Map<ServerWebSocket<{source: string}>, string>();
const starting_time = new Date();
let key = await db.fetch("key")
if(!key) {
  key = generateRandomString(5);
  db.modify("key", key);
}
// end todo

let decks = new Map<string, Deck>();

const HOURS_TO_MS = (h: number) => { return (h * 60 * 60 * 1000) };

await db.backup_database();
setInterval(async () => { await db.backup_database(); }, HOURS_TO_MS(3));

let stats: any = null;
const update_stats = async () => {
    let visitor_count_2 = await db.fetch("visitors") || 0;
    stats = JSON.stringify({
      "key": key, 
      "visitor-count": visitor_count_2, 
      "uptime": Math.floor((new Date().getTime() - starting_time.getTime())/ 1000),
      "disabled_features": disabled_features
    });
}
log.log("server initalized >:3", "SERVER");
const server = Bun.serve({
  port: 8081,
  /*tls: {
    cert: Bun.file("/home/thebadlorax/certs/fullchain.pem"),
    key: Bun.file("/home/thebadlorax/certs/privkey.pem"),
  },*/
  async fetch(req) { // api
    const req_url = new URL(req.url);
    let url = req_url.pathname;
    let subdomain = req_url.hostname.replace("www.", "");
    const protocol = req_url.protocol;
    if(protocol == "http:") subdomain += ".dev"
    let cd, filePath, cdFileName;

    if(url.includes("/subdomain=")) {
      let found_subdomain = url.split("/subdomain=")[1]?.split("/")[0]
      if(found_subdomain) {
        subdomain = found_subdomain
        url = url.replace(`/subdomain=${found_subdomain}`, "")
      }
    } else {
      subdomain = getSubdomain(subdomain);
    };

    if (req.method === "OPTIONS") {
      return corsResponse(null, {
        status: 204,
        headers: CORS_HEADERS,
      });
    }; // cors shit

    switch(subdomain) {
      case "api":
        switch(url) {
          case "/news": {
            return corsResponse(JSON.stringify(news), {
              headers: { "Content-Type": "application/json" },
            });
          }
          
          case "/file/download":
            if (req.method !== "GET") return corsResponse(null, { status: 405 });
        
            cd = req.headers.get("content-disposition");
            if (!cd) return corsResponse(null, { status: 400 });
          
            filePath = cd.split("=")[1];
            if (!filePath) return corsResponse(null, { status: 400 });
            console.log(filePath);
            filePath = filePath.replaceAll(".", "").replaceAll("/", "")
          
            const file = Bun.file(filePath);
            if (!(await file.exists())) return corsResponse("no file", { status: 404 });
          
            const filename = filePath.split("/").pop();
          
            return corsResponse(file, {
              headers: {
                "Content-Type": "application/octet-stream",
                "Content-Disposition": `attachment; filename="${filename}"`,
                "Content-Length": String(file.size),
              },
            });
          case "/file/query":
            if(req.method != "POST") return corsResponse(null, { status: 405 });
            let req_json_9 = await req.json();
            let folder_2 = req_json_9["folder"];
            if(!folder_2) folder_2 = "dont_put_anything_here"
            folder_2 = folder_2.replaceAll(".", "").replaceAll("/", "")
            if(folder_2 == "") return corsResponse(JSON.stringify([]), { headers: { "Content-Type": "application/json" } });
            let name_2 = req_json_9["name"];
            let pass_2 = req_json_9["pass"];

            let user_2 = await auth.fetchAccount(name_2, pass_2);
            if(!user_2) return corsResponse(null, { status: 401 });

            let is_protected_4 = await auth.folderIsOwned(folder_2);
            if(is_protected_4 && !user_2.ownedFolders.includes(folder_2)) return corsResponse(null, { status: 401 });
      
            const glob = new Glob(`public/${folder_2}/*`);
            var data = [];
      
            for (const file of glob.scanSync(".")) {
              data.push(new Array(file, `${Bun.file(file).size}`))
            }
      
            data.sort();
      
            return corsResponse(JSON.stringify(data), {
              headers: { "Content-Type": "application/json" },
            });
          case "/file/upload":
            if(req.method != "POST") return corsResponse(null, { status: 405 });
            cd = req.headers.get("content-disposition");
            if (!cd) return corsResponse(null, { status: 400 });
            if (!req.body) return corsResponse(null, { status: 400 });
            cdFileName = cd.split(";")[1];
            if (!cdFileName) return corsResponse(null, { status: 400 });
            let fileName = cdFileName.split("=")[1];
            if (!fileName) return corsResponse(null, { status: 400 });
            let password_3 = cd.split(";")[2];
            let password_3_string = password_3?.split("=")[1];

            // TODO: add who uploaded and time to context menu
            let is_protected_3 = await db.fetch(`/${fileName.split("/").at(0)}`)

            if(is_protected_3) {
              if(!password_3_string || !password_3_string === is_protected_3.split(";")[1]) {
                return corsResponse(null, { status: 403 })
              }
            }

            filePath = `public/${fileName}`;
            if(filePath == `public/tutorial.txt`) return corsResponse(null, { status: 403 }); 
            await Bun.write(filePath.replaceAll(" ", ""), await streamToBlob(req.body));
            log.log(`User uploaded file: ${filePath}`, "API");
            return corsResponse(null, { status: 201 });
          case "/file/delete":
            if(req.method != "POST") return corsResponse(null, { status: 405 });
            cd = req.headers.get("content-disposition");
            if (!cd) return corsResponse(null, { status: 400 });
            cdFileName = cd.split(";")[1];
            if (!cdFileName) return corsResponse(null, { status: 400 });
            filePath = cdFileName.split("=")[1];
            if (!filePath) return corsResponse(null, { status: 400 });
            filePath = filePath.replaceAll(".", "").replaceAll("/", "")
            if(filePath.includes("tutorial.txt")) return corsResponse(null, { status: 403 }); 
            await deleteFile(filePath);
            log.log(`User deleted file: ${filePath}`, "API");
            return corsResponse(null, { status: 201 });
          case "/file/rename":
            if(req.method != "POST") return corsResponse(null, { status: 405 });
            cd = req.headers.get("content-disposition");
            if (!cd) return corsResponse(null, { status: 400 });
            cdFileName = cd.split(";")[1];
            if (!cdFileName) return corsResponse(null, { status: 400 });
            filePath = cdFileName.split("=")[1];
            if (!filePath) return corsResponse(null, { status: 400 });
            //filePath = filePath.replaceAll(".", "").replaceAll("/", "")
            if(filePath.includes("tutorial.txt")) return corsResponse(null, { status: 403 }); 
            const newNamecd = cd.split(";")[2];
            let newName = newNamecd?.split("=")[1];
            if (!newName) return corsResponse(null, { status: 400 });
            await renameFile(filePath, newName);
            log.log(`User renamed file ${filePath} to ${newName}`, "API");
            return corsResponse(null, { status: 201 });
          case "/file/protect":
            if(req.method != "POST") return corsResponse(null, { status: 405 });
            let req_json_7;
            try { req_json_7 = await req.json(); }
            catch { return corsResponse(null, { status: 400 }); }

            let protected_2 = await auth.ownFolder(req_json_7["name"], req_json_7["pass"], req_json_7["folder"]);
            if(protected_2) {
              log.log(`Protected directory ${req_json_7["folder"]}`, "API");
              return corsResponse(null, { status: 200 });
            } else {
              return corsResponse(null, { status: 400 });
            };
          case "/file/protected":
            if(req.method != "POST") return corsResponse(null, { status: 405 });
            let req_json_8 = await req.json();
            let folder = req_json_8["folder"];

            let is_protected_2 = await auth.folderIsOwned(folder);
            return corsResponse(null, { status: is_protected_2 ? 200 : 400 });
          case "/file/unprotect":
            if(req.method != "POST") return corsResponse(null, { status: 405 });
            let rec_3;
            try { rec_3 = await req.json(); }
            catch { return corsResponse(null, { status: 400 }); }
            let user2 = await auth.fetchAccount(rec_3["name"], rec_3["pass"])
            if(!user2) return corsResponse(null, { status: 401 });
            let folder2 = rec_3["folder"];

            let already_protected_2 = await auth.folderIsOwned(folder2);
            if(!already_protected_2) return corsResponse(null, { status: 404 });

            if(user2.ownedFolders.includes(folder2)) {
              if(!await auth.releaseFolder(rec_3["name"], rec_3["pass"], folder2)) return corsResponse(null, { status: 400 });
              log.log(`Unprotected directory: ${filePath}`, "API");
              return corsResponse(null, {status: 200})
            }

            return corsResponse(null, { status: 400 });
          case "/hosting/toggle":
            if(req.method != "POST") return corsResponse(null, { status: 405 });
            cd = req.headers.get("content-disposition");
            if (!cd) return corsResponse(null, { status: 400 });
            cdFileName = cd.split(";")[1];
            if (!cdFileName) return corsResponse(null, { status: 400 });
            filePath = cdFileName.split("=")[1];
            if (!filePath) return corsResponse(null, { status: 400 });
            if(filePath[0] != "/") return corsResponse(null, { status: 400 });

            let is_hosting = await db.fetch(filePath + "_hosting");
            // @ts-expect-error
            if(!is_hosting) db.modify(filePath + "_hosting", "true")
            // @ts-expect-error
            else db.modify(filePath + "_hosting", "")
            log.log(`Hosting toggled on directory: ${filePath}`, "API");
            return corsResponse(null, { status: 200 });
          case "/hosting/query":
            if(req.method != "GET") return corsResponse(null, { status: 405 });
            cd = req.headers.get("content-disposition");
            if (!cd) return corsResponse(null, { status: 400 });
            cdFileName = cd.split(";")[1];
            if (!cdFileName) return corsResponse(null, { status: 400 });
            filePath = cdFileName.split("=")[1];
            if (!filePath) return corsResponse(null, { status: 400 });

            let is_hosting_2 = await db.fetch(`/${filePath}_hosting`);
            if(is_hosting_2) return corsResponse(null, { status: 200 })
            return corsResponse(null, { status: 400 });
          
          case "/gambling/cards/create":
            if(req.method != "POST") return corsResponse(null, { status: 405 });
            let instance_id = generateRandomString(5);
            decks.set(instance_id, new Deck());
            return corsResponse(JSON.stringify({"id": instance_id}), { status: 201});
          case "/gambling/cards/draw":
            if(req.method != "POST") return corsResponse(null, { status: 405 });
            let json = await req.json()
            let deck_id = json["id"];
            let deck = decks.get(deck_id);
            if(!deck) return corsResponse(null, { status: 404 });
            return corsResponse(JSON.stringify({"card": deck.draw()}), { status: 201});
          case "/gambling/snail/bet":
            if(req.method != "POST") return corsResponse(null, { status: 405 });
            let rec_json = await req.json();
            let bet_snail = rec_json["bet"];
            let wager = rec_json["wager"]
            let user_name = rec_json["name"];
            let user_pass = rec_json["pass"]
            let user = await auth.fetchAccount(user_name, user_pass);
            let user_points;
            if(!user) { wager = 0; user_points = 0;}
            else user_points = user.statistics.points;
            let speed_division = Math.floor((Math.random() * 3)+1);
            let speed_multipler = (Math.random()*0.5) + 0.5;
            const fps = 60;
            const time = 15;
            let historical_speeds: Array<Array<number>> = []
            let speeds = [0, 0, 0, 0]
            let positions = [6, 6, 6, 6]
            const finish = 87;
            let winner = null;
            let frame_won = -1;
            let frame_count = -1;
            wager = clamp(wager, 0, user_points); // maximum and minimum bet serverside

            for(let x = 0; x < time*speed_division; x++) { // simulate
              historical_speeds.push(speeds);
              speeds = [
                ((Math.random() * 4)+1)*speed_multipler, 
                ((Math.random() * 4)+1)*speed_multipler, 
                ((Math.random() * 4)+1)*speed_multipler, 
                ((Math.random() * 4)+1)*speed_multipler,
              ] // refresh speeds
              for(let y = 0; y < fps/speed_division; y++) {
                frame_count += 1;
                positions[0]! += (.07*speeds[0]!)
                positions[1]! += (.07*speeds[1]!)
                positions[2]! += (.07*speeds[2]!)
                positions[3]! += (.07*speeds[3]!)

                if(winner == null) {
                  for(let z = 0; z < positions.length; z++) {
                    if(positions[z]! >= finish) {
                      winner = z; frame_won = frame_count;
                    }
                  }
                }
              }
            }
            historical_speeds.push(speeds); historical_speeds.shift(); // first speeds are [0, 0, 0, 0]

            if(winner == bet_snail && user_points && user) {
              auth.changePoints(user_name, user_pass, wager);
            } else if(winner != bet_snail && bet_snail != null && user) {
              auth.changePoints(user_name, user_pass, -wager);
            }

            return corsResponse(JSON.stringify({
              "speed-division": speed_division,
              "time": time,
              "fps": fps,
              "speeds": historical_speeds, 
              "winner": winner,
              "frame-won": frame_won
            }), { status: 200 });
          case "/gambling/live":
            const success_2 = server.upgrade(req, {
              data: { source: "/gambling/live" }, // Attach per-socket data
            });
            if(success_2) return undefined;
            return corsResponse("WebSocket upgrade failed", { status: 400 });
          
          case "/chat/live":
            const success = server.upgrade(req, {
              data: { source: "/chat/live" }, // Attach per-socket data
            });
            if(success) return undefined;
            return corsResponse("WebSocket upgrade failed", { status: 400 });
          case "/chat/emojis":
            try {
              const emojis = Bun.file("src/res/emojis.json"); // path to your JSON
              return corsResponse(emojis, {
                headers: {
                  "Content-Type": "application/json",
                },
              });
            } catch (err) {
              return corsResponse(JSON.stringify({ error: "Could not load emojis" }), {
                status: 500,
                headers: { "Content-Type": "application/json" },
              });
            };
          case "/chat/download": {
            let req_json;
            try { req_json = await req.json(); }
            catch { return corsResponse(null, { status: 401 }); };
            let chat_id = req_json.id;
            if(!chat_id) { return corsResponse(null, { status: 401 }); };

            let chatroom = chat.fromID(chat_id);
            if(!chatroom) { return corsResponse(null, { status: 401 }); };
            let data = await chatroom.fetchMessagesFromHistory(-1, true);
            if(!data) return;

            const messageToJSON = (msg: message) => {
              return {
                "content": msg.content,
                "type": msg.type,
                "timestamp": msg.timestamp
              }
            }

            // @ts-expect-error
            let parsed = [];
            data.forEach(m => { parsed.push(messageToJSON(m)); })

            const blob = new Blob(
              // @ts-expect-error
              [JSON.stringify({"id": chatroom.id, "messages": parsed, "assignees": await chatroom.fetchProperty("assignees"), 
              "display_name": await chatroom.fetchProperty("display_name") || "", "owner": await chatroom.fetchProperty("owner") || "",
              "text_cooldown": await chatroom.fetchProperty("text_cooldown") || "1000"
              })],
              { type: "application/json" }
            );

            return corsResponse(blob, {
              headers: {
                "Content-Type": "application/json",
              },
            });
          }
          
          case "/stats": {
            if(req.method != "GET") return corsResponse(null, { status: 405 });
            return corsResponse(stats, { status: 200});
          }
          
          case "/user/init":
            let id = generateRandomString(10);
            visitor_count += 1;
            // @ts-expect-error
            db.modify("visitors", visitor_count.toString())
            return corsResponse(JSON.stringify({"id": `${key}-${id}`}), { status: 200});
          case "/user/account/create":
            if(req.method != "POST") return corsResponse(null, { status: 405 });
            let req_json;
            try { req_json = await req.json(); }
            catch { return corsResponse(null, { status: 401 }); }
            if(req_json["name"].trim() == ""/* || req_json["name"].trim().length < 4*/) return corsResponse(null, { status: 401 });
            if(await auth.fetchAccount(req_json["name"], req_json["pass"])) return corsResponse(null, { status: 400 });
            let acc = await auth.createAccount(req_json["name"], req_json["pass"]);
            if(!acc) return corsResponse(null, { status: 401 });
            return corsResponse(JSON.stringify(userToJSON(acc)), { status: 201 });
          case "/user/account/fetch":
              if(req.method != "POST") return corsResponse(null, { status: 405 });
              let req_json_2;
              try { req_json_2 = await req.json(); }
              catch { return corsResponse(null, { status: 404 }); }
              let acc_2 = await auth.fetchAccount(req_json_2["name"], req_json_2["pass"]);
              if(!acc_2) return corsResponse(null, { status: 404 });
              return corsResponse(JSON.stringify(userToJSON(acc_2)), { status: 200 });
          case "/user/account/rename":
              if(req.method != "POST") return corsResponse(null, { status: 405 });
              let req_json_4;
              try { req_json_4 = await req.json(); }
              catch { return corsResponse(null, { status: 404 }); }
              await auth.renameAccount(req_json_4["name"], req_json_4["pass"], req_json_4["new_name"]);
              return corsResponse(null, { status: 200 });
          case "/user/account/exists":
              if(req.method != "POST") return corsResponse(null, { status: 405 });
              let req_json_5; try { req_json_5 = await req.json(); }
              catch { return corsResponse(null, { status: 404 }); }
              let acc_5 = await auth.exists(req_json_5["name"]);
              if(acc_5) return corsResponse(null, { status: 200 });
              else return corsResponse(null, { status: 404 });
          case "/user/account/delete":
              if(req.method != "POST") return corsResponse(null, { status: 405 });
              let req_json_3;
              try { req_json_3 = await req.json(); }
              catch { return corsResponse(null, { status: 404 }); }
              if(!await auth.exists(req_json_3["name"])) return corsResponse(null, { status: 404 });
              await auth.deleteAccount(req_json_3["name"], req_json_3["pass"]);
              return corsResponse(null, { status: 200 });
          case "/user/account/update":
              if(req.method != "POST") return corsResponse(null, { status: 405 });
              let req_json_6;
              try { req_json_6 = await req.json(); }
              catch { return corsResponse(null, { status: 404 }); }
              if(!await auth.exists(req_json_6["name"])) return corsResponse(null, { status: 404 });
              let acc_6 = await auth.updateAccount(req_json_6["name"], req_json_6["pass"], req_json_6["updated"]);
              if(!acc_6) return corsResponse(null, { status: 400 });
              return corsResponse(JSON.stringify(userToJSON(acc_6)), { status: 200 });
          case "/user/account/changePoints":
            if(req.method != "POST") return corsResponse(null, { status: 405 });
            let req_json2 = await req.json(); 
            await auth.changePoints(req_json2["name"], req_json2["pass"], parseInt(req_json2["amt"]))
            return corsResponse(null, { status: 200 });
          
          case "/admin/verify": {
            if(req.method != "POST") return corsResponse(null, { status: 405 });
            let json = await req.json(); 
            let e; try { e = await auth.checkPass(json["name"], json["pass"]); }
            catch { return corsResponse(null, { status: 401 }); }
            if(!e) return corsResponse(null, { status: 401 });

            let admins = await db.fetch("admins") || ["admin"];
            if(!admins.includes(json["name"])) return corsResponse(null, { status: 401 });
            return corsResponse(null, { status: 200 });
          }
          case "/admin/giveAdmin": {
            if(req.method != "POST") return corsResponse(null, { status: 405 });
            let json = await req.json(); 
            let e; try { e = await auth.checkPass(json["name"], json["pass"]); }
            catch { return corsResponse(null, { status: 401 }); }
            if(!e) return corsResponse(null, { status: 401 });
            let admins = await db.fetch("admins") || ["admin"];
            if(!admins.includes(json["name"])) return corsResponse(null, { status: 401 });

            if(!await auth.exists(json["name2"])) return corsResponse(null, { status: 400 });

            admins.push(json.name2);
            db.modify("admins", admins);
            return corsResponse(null, { status: 200 });
          }
          case "/admin/revokeAdmin": {
            if(req.method != "POST") return corsResponse(null, { status: 405 });
            let json = await req.json(); 
            let e; try { e = await auth.checkPass(json["name"], json["pass"]); }
            catch { return corsResponse(null, { status: 401 }); }
            if(!e) return corsResponse(null, { status: 401 });
            let admins = await db.fetch("admins") || ["admin"];
            if(!admins.includes(json["name"])) return corsResponse(null, { status: 401 });

            if(!await auth.exists(json["name2"])) return corsResponse(null, { status: 400 });
            if(json["name2"] == "admin") return corsResponse(null, { status: 400 }); 

            admins.splice(admins.indexOf(json.name2));
            db.modify("admins", admins);
            return corsResponse(null, { status: 200 });
          }
          case "/admin/changeNews": {
            if(req.method != "POST") return corsResponse(null, { status: 405 });
            let json = await req.json(); 
            let e; try { e = await auth.checkPass(json["name"], json["pass"]); }
            catch { return corsResponse(null, { status: 401 }); }
            if(!e) return corsResponse(null, { status: 401 });
            let admins = await db.fetch("admins") || ["admin"];
            if(!admins.includes(json["name"])) return corsResponse(null, { status: 401 });

            db.modify("news", json["news"]);
            await reset_news();
            return corsResponse(null, { status: 200 });
          }
          case "/admin/getID": {
            if(req.method != "POST") return corsResponse(null, { status: 405 });
            let json = await req.json(); 
            let e; try { e = await auth.checkPass(json["name"], json["pass"]); }
            catch { return corsResponse(null, { status: 401 }); }
            if(!e) return corsResponse(null, { status: 401 });
            let admins = await db.fetch("admins") || ["admin"];
            if(!admins.includes(json["name"])) return corsResponse(null, { status: 401 });

            if(!await auth.exists(json["nameToFetch"])) return corsResponse(null, { status: 400 });
            let id = await auth.fetchUserID(json["nameToFetch"]);
            return corsResponse(JSON.stringify({"id": id}), { status: 200 });
          }
          case "/admin/fetchPass": {
            if(req.method != "POST") return corsResponse(null, { status: 405 });
            let json = await req.json(); 
            let e; try { e = await auth.checkPass(json["name"], json["pass"]); }
            catch { return corsResponse(null, { status: 401 }); };
            if(!e) return corsResponse(null, { status: 401 });
            let admins = await db.fetch("admins") || ["admin"];
            if(!admins.includes(json["name"])) return corsResponse(null, { status: 401 });

            if(!await auth.exists(json["nameToFetch"])) return corsResponse(null, { status: 400 });
            if(json["nameToFetch"] == "admin") return corsResponse(null, { status: 400 }); 
            let pass: any = await auth._adminFetch(json["nameToFetch"]);
            if(!pass) return corsResponse(null, { status: 400 });
            pass = pass.account.pass;
            return corsResponse(JSON.stringify({"pass": pass}), { status: 200 });
          }
          case "/admin/deleteAccount": {
            if(req.method != "POST") return corsResponse(null, { status: 405 });
            let json = await req.json(); 
            let e; try { e = await auth.checkPass(json["name"], json["pass"]); }
            catch { return corsResponse(null, { status: 401 }); };
            if(!e) return corsResponse(null, { status: 401 });
            let admins = await db.fetch("admins") || ["admin"];
            if(!admins.includes(json["name"])) return corsResponse(null, { status: 401 });

            if(!await auth.exists(json["name2"])) return corsResponse(null, { status: 400 });
            if(json["name2"] == "admin") return corsResponse(null, { status: 400 }); 
            let acc: any = await auth._adminFetch(json["name2"]);
            if(!acc) return corsResponse(null, { status: 400 });
            auth.deleteAccount(json["name2"], acc.account.pass);
            return corsResponse(null, { status: 200 });
          }
          case "/admin/changePassword": {
            if(req.method != "POST") return corsResponse(null, { status: 405 });
            let json = await req.json(); 
            let e; try { e = await auth.checkPass(json["name"], json["pass"]); }
            catch { return corsResponse(null, { status: 401 }); };
            if(!e) return corsResponse(null, { status: 401 });
            let admins = await db.fetch("admins") || ["admin"];
            if(!admins.includes(json["name"])) return corsResponse(null, { status: 401 });

            if(!await auth.exists(json["name2"])) return corsResponse(null, { status: 400 });
            if(json["name2"] == "admin") return corsResponse(null, { status: 400 }); 
            let acc: any = await auth._adminFetch(json["name2"]);
            if(!acc) return corsResponse(null, { status: 400 });
            let old = acc.account.pass
            let new_acc = acc;
            new_acc.account.pass = json["pass2"];
            await auth._adminUpdate(json["name2"], old, new_acc);
            return corsResponse(null, { status: 200 });
          }
          case "/admin/setPoints": {
            if(req.method != "POST") return corsResponse(null, { status: 405 });
            let json = await req.json(); 
            let e; try { e = await auth.checkPass(json["name"], json["pass"]); }
            catch { return corsResponse(null, { status: 401 }); };
            if(!e) return corsResponse(null, { status: 401 });
            let admins = await db.fetch("admins") || ["admin"];
            if(!admins.includes(json["name"])) return corsResponse(null, { status: 401 });

            if(!await auth.exists(json["name2"])) return corsResponse(null, { status: 400 });
            if(json["name2"] == "admin") return corsResponse(null, { status: 400 }); 
            let acc: any = await auth._adminFetch(json["name2"]);
            if(!acc) return corsResponse(null, { status: 400 });
            let old = acc.account.pass
            let new_acc = acc;
            new_acc.statistics.points = parseInt(json["amt"]);
            await auth._adminUpdate(json["name2"], old, new_acc);
            return corsResponse(null, { status: 200 });
          }
          case "/admin/deleteFeedback": {
            if(req.method != "POST") return corsResponse(null, { status: 405 });
            let json = await req.json(); 
            let e; try { e = await auth.checkPass(json["name"], json["pass"]); }
            catch { return corsResponse(null, { status: 401 }); };
            if(!e) return corsResponse(null, { status: 401 });
            let admins = await db.fetch("admins") || ["admin"];
            if(!admins.includes(json["name"])) return corsResponse(null, { status: 401 });

            let fb = await db.fetch("feedback") || new Array();
            let index = fb.indexOf(json.feedback);
            if(index == -1) return corsResponse(null, { status: 400 });
            fb.splice(index, 1);
            db.modify("feedback", fb);
            return corsResponse(null, { status: 200 });
          }
          case "/admin/resetDatabaseKey": {
            if(req.method != "POST") return corsResponse(null, { status: 405 });
            let json = await req.json(); 
            let e; try { e = await auth.checkPass(json["name"], json["pass"]); }
            catch { return corsResponse(null, { status: 401 }); };
            if(!e) return corsResponse(null, { status: 401 });
            let admins = await db.fetch("admins") || ["admin"];
            if(!admins.includes(json["name"])) return corsResponse(null, { status: 401 });

            // @ts-expect-error
            db.modify(json.key, null);
            return corsResponse(null, { status: 200 });
          }
          case "/admin/fetchDatabase": {
            if(req.method != "POST") return corsResponse(null, { status: 405 });
            let json = await req.json(); 
            let e; try { e = await auth.checkPass(json["name"], json["pass"]); }
            catch { return corsResponse(null, { status: 401 }); };
            if(!e) return corsResponse(null, { status: 401 });
            let admins = await db.fetch("admins") || ["admin"];
            if(!admins.includes(json["name"])) return corsResponse(null, { status: 401 });

            try {
              let data = Bun.file(db.path);
              data = await data.json();
              // @ts-expect-error
              delete data.auth.users.admin
              return corsResponse(JSON.stringify(data), {
                headers: {
                  "Content-Type": "application/json",
                },
              });
            } catch (err) {
              return corsResponse(JSON.stringify({ error: "failure to get database" }), {
                status: 500,
                headers: { "Content-Type": "application/json" },
              });
            };
          }
          case "/admin/restoreDatabase": {
            if(req.method != "POST") return corsResponse(null, { status: 405 });
            let json = await req.json(); 
            let e; try { e = await auth.checkPass(json["name"], json["pass"]); }
            catch { return corsResponse(null, { status: 401 }); };
            if(!e) return corsResponse(null, { status: 401 });
            let admins = await db.fetch("admins") || ["admin"];
            if(!admins.includes(json["name"])) return corsResponse(null, { status: 401 });

            await db.recreate_backup_database();
            return corsResponse(null, { status: 200 });
          }
          case "/admin/dbInfo": {
            if(req.method != "POST") return corsResponse(null, { status: 405 });
            let json = await req.json(); 
            let e; try { e = await auth.checkPass(json["name"], json["pass"]); }
            catch { return corsResponse(null, { status: 401 }); };
            if(!e) return corsResponse(null, { status: 401 });
            let admins = await db.fetch("admins") || ["admin"];
            if(!admins.includes(json["name"])) return corsResponse(null, { status: 401 });

            let file = Bun.file(db.path);
            let fsize = file.size;

            return corsResponse(JSON.stringify({"bk_diff": Date.now() - db.last_backup_time, "size": fsize}), { status: 200 });
          }
          case "/admin/disableFeature": {
            if(req.method != "POST") return corsResponse(null, { status: 405 });
            let json = await req.json(); 
            let e; try { e = await auth.checkPass(json["name"], json["pass"]); }
            catch { return corsResponse(null, { status: 401 }); };
            if(!e) return corsResponse(null, { status: 401 });
            let admins = await db.fetch("admins") || ["admin"];
            if(!admins.includes(json["name"])) return corsResponse(null, { status: 401 });

            let disabled = await db.fetch("disabled_features") || [];
            disabled.push(json.feature);
            disabled = [...new Set(disabled)];
            disabled_features.push(json.feature);
            disabled_features = [...new Set(disabled_features)];
            db.modify("disabled_features", disabled);

            switch(json.feature) {
              case "chat": {
                await chat.broadcastToAll(JSON.stringify({"type": "wizard", "method": "sendHome", "content": "byebye"}))
              }
            }
            return corsResponse(null, { status: 200 });
          }
          case "/admin/enableFeature": {
            if(req.method != "POST") return corsResponse(null, { status: 405 });
            let json = await req.json(); 
            let e; try { e = await auth.checkPass(json["name"], json["pass"]); }
            catch { return corsResponse(null, { status: 401 }); };
            if(!e) return corsResponse(null, { status: 401 });
            let admins = await db.fetch("admins") || ["admin"];
            if(!admins.includes(json["name"])) return corsResponse(null, { status: 401 });

            let disabled = await db.fetch("disabled_features") || [];
            if(!disabled.includes(json.feature)) return corsResponse(null, { status: 200 });;
            disabled.splice(disabled.indexOf(json.feature));
            disabled = [...new Set(disabled)];
            disabled_features.splice(disabled_features.indexOf(json.feature));
            disabled_features = [...new Set(disabled_features)];
            db.modify("disabled_features", disabled);
            return corsResponse(null, { status: 200 });
          }

          case "/feedback/give": {
            if(req.method != "POST") return corsResponse(null, { status: 405 });
            let json = await req.json(); 
            let fb = await db.fetch("feedback") || new Array();
            fb.push(json.feedback.slice(0, 250));
            db.modify("feedback", fb);
            return corsResponse(null, { status: 200 });
          }
          case "/feedback/fetch": {
            let fb = await db.fetch("feedback") || new Array();
            return corsResponse(JSON.stringify({"feedback": fb}), { status: 200 }); 
          }

          case "/game/files":
            const glob2 = new Glob(`src/res/game/**/*`);
            var data = [];
      
            for (const file of glob2.scanSync(".")) {
              data.push(file.replace("src/", ""));
            }

            return corsResponse(JSON.stringify(data), {
              headers: { "Content-Type": "application/json" },
          });
          case "/archive/game/data/fetch": {
            let data = Bun.file("src/res/game/data.json");
            let user_json = await req.json();
            let user = await auth.fetchAccount(user_json.name, user_json.pass);
            if(!user) return corsResponse(null, { status: 401 });
            let json = await data.json();
            let player_data = await db.fetch("game") || GameWizard.defaultGameData;
            
            player_data = player_data.player_data || {};
            player_data = player_data[user.account.id] || GameWizard.defaultPlayerData;
            json = {...json, ...{"player_data": player_data}};
            return corsResponse(JSON.stringify(json), { status: 200 });
          }
          case "/archive/game/data/pushSettings": {
            let user_json = await req.json();
            let user = await auth.fetchAccount(user_json.name, user_json.pass);
            if(!user) return corsResponse(null, { status: 401 });
            let d = await db.fetch("game") || GameWizard.defaultGameData;
            let x = d.player_data[user.account.id] ?? GameWizard.defaultPlayerData
            x.settings = user_json.new;
            d.player_data[user.account.id] = x;
            db.modify("game", d);
            return corsResponse(null, { status: 200 });
          }
          case "/archive/game/data/clearSettings": {
            let user_json = await req.json();
            let user = await auth.fetchAccount(user_json.name, user_json.pass);
            if(!user) return corsResponse(null, { status: 401 });
            let d = await db.fetch("game") || GameWizard.defaultGameData;
            delete d.player_data[user.account.id].settings;
            db.modify("game", d);
            return corsResponse(null, { status: 200 });
          }
          case "/archive/game/analytics/perfTest": {
            let user_json = await req.json();
            let user = await auth.fetchAccount(user_json.name, user_json.pass);
            if(!user) return corsResponse(null, { status: 401 });
            let d = await db.fetch("game") || GameWizard.defaultGameData;
            if(!d.analytics) d.analytics = {};
            if(!d.analytics.perfTests) d.analytics.perfTests = [];
            d.analytics.perfTests.push(user_json.data);
            db.modify("game", d);
            return corsResponse(null, { status: 200 });
          }
          case "/archive/game/live": {
            const success = server.upgrade(req, {
              data: { source: "/game/live" }, // Attach per-socket data
            });
            if(success) return undefined;
            return corsResponse("WebSocket upgrade failed", { status: 400 });
          }
          case "/archive/longwalk/win": {
            if(req.method != "POST") return corsResponse(null, { status: 405 });
            let json = await req.json(); 
            let wishes = await db.fetch("longwalk_wishes") || new Array();
            wishes.push(`${json.name ?? "n/a server"}: ${json.wish ?? "n/a server"} ||| username: ${json.user.account.name ?? "n/a server"}`);
            db.modify("longwalk_wishes", wishes);
            return corsResponse(null, { status: 200 });
            break;
          }
          case "/archive/mmo/live": {
            const success = server.upgrade(req, {
              data: { source: "/mmo/live" }, // Attach per-socket data
            });
            if(success) return undefined;
            return corsResponse("WebSocket upgrade failed", { status: 400 });
          }

          case "/music/streamAudio": {
            const u = req_url.searchParams.get("url");
            if(!u) return corsResponse(null, { status: 400 });
            return corsResponse(MusicWizard.youtubeToAudio(u), {
              headers: {
                  "Content-Type": "audio/webm",
              },
            });
          }
          case "/music/downloadMp3": {
            const u = req_url.searchParams.get("url");
            if(!u) return corsResponse(null, { status: 400 });
            return corsResponse(MusicWizard.youtubeToMp3(u), {
              headers: {
                  "Content-Type": "audio/mp3",
              },
            });
          }
          case "/music/getPlaylists": {
            const json = await req.json();
            return corsResponse(JSON.stringify(await music.getPlaylists(json.name)), { status: 200 }); 
          }
          case "/music/createPlaylist": {
            if(req.method != "POST") return corsResponse(null, { status: 405 });
            let json = await req.json(); 
            let e; try { e = await auth.checkPass(json["name"], json["pass"]); }
            catch { return corsResponse(null, { status: 401 }); }
            if(!e) return corsResponse(null, { status: 401 });

            let p = await music.createPlaylist(json.name, json.pass, json.pname);
            if(!p) return corsResponse(null, { status: 400 }); 
            return corsResponse(JSON.stringify(MusicWizard.serializePlaylist(p)), { status: 200 }); 
          }
          case "/music/appendSongToPlaylist": {
            if(req.method != "POST") return corsResponse(null, { status: 405 });
            let json = await req.json(); 
            let e; try { e = await auth.checkPass(json["name"], json["pass"]); }
            catch { return corsResponse(null, { status: 401 }); }
            if(!e) return corsResponse(null, { status: 401 });

            let playlists = await music.getPlaylists(json.name);
            let p = playlists[json.pname];
            if(!p) return corsResponse(null, { status: 400 }); 
            await music.appendSongToPlaylist(p, json.song);
            music.updatePlaylist(json.name, json.pass, json.pname, p);
            return corsResponse(null, { status: 200 }); 
          }
          case "/music/removeSongFromPlaylist": {
            if(req.method != "POST") return corsResponse(null, { status: 405 });
            let json = await req.json(); 
            let e; try { e = await auth.checkPass(json["name"], json["pass"]); }
            catch { return corsResponse(null, { status: 401 }); }
            if(!e) return corsResponse(null, { status: 401 });

            let playlists = await music.getPlaylists(json.name);
            let p = playlists[json.pname];
            if(!p) return corsResponse(null, { status: 400 }); 
            music.removeSongFromPlaylist(p, json.song);
            music.updatePlaylist(json.name, json.pass, json.pname, p);
            return corsResponse(null, { status: 200 }); 
          }
          case "/music/deletePlaylist": {
            if(req.method != "POST") return corsResponse(null, { status: 405 });
            let json = await req.json(); 
            let e; try { e = await auth.checkPass(json["name"], json["pass"]); }
            catch { return corsResponse(null, { status: 401 }); }
            if(!e) return corsResponse(null, { status: 401 });

            await music.deletePlaylist(json.name, json.pass, json.pname);
            return corsResponse(null, { status: 200 }); 
          }
          case "/music/renamePlaylist": {
            if(req.method != "POST") return corsResponse(null, { status: 405 });
            let json = await req.json(); 
            let e; try { e = await auth.checkPass(json["name"], json["pass"]); }
            catch { return corsResponse(null, { status: 401 }); }
            if(!e) return corsResponse(null, { status: 401 });

            await music.renamePlaylist(json.name, json.pass, json.pname, json.nname);
            return corsResponse(null, { status: 200 }); 
          }
          case "/music/getDataFromURL": {
            let json = await req.json(); 
            let data = await MusicWizard.urlToData(json.song);
            if(!data) return corsResponse(null, { status: 400 }); 
            return corsResponse(JSON.stringify(data), { status: 200 }); 
          }

          case "/garden/files": {
            const glob2 = new Glob(`src/res/garden/**/*`);
            var data = [];
      
            for (const file of glob2.scanSync(".")) {
              data.push(file.replace("src/res/garden/", ""));
            }

            return corsResponse(JSON.stringify(data), {
              headers: { "Content-Type": "application/json" },
            });
          }
          case "/garden/saves/set": {
            const json = await req.json();
            let user = await auth.fetchAccount(json.name, json.pass);
            
            if(json.save == null) return corsResponse(null, { status: 400 });
            if(!user) return corsResponse(null, { status: 401 });

            let data = await db.fetch("garden") ?? { "player_data": {} };
            let pd = data.player_data[user.account.id] ?? { "saves": [null, null, null], "selected_slot": 0 }
            pd.saves[pd.selected_slot] = {"data": json.save, "time": json.time };
            data.player_data[user.account.id] = pd;
            db.modify("garden", data);
            return corsResponse(null, { status: 200 });
          }
          case "/garden/saves/wipe": {
            const json = await req.json();
            let user = await auth.fetchAccount(json.name, json.pass);
            
            if(!user) return corsResponse(null, { status: 401 });

            const slot = json.slot;

            let data = await db.fetch("garden") ?? { "player_data": {} };
            let pd = data.player_data[user.account.id] ?? { "saves": [null, null, null], "selected_slot": 0 }
            pd.saves[slot] = null;
            data.player_data[user.account.id] = pd;
            db.modify("garden", data);
            return corsResponse(JSON.stringify({
              // @ts-expect-error
              "remaining_saves": pd.saves.filter(s => s != null).map(s => pd.saves.indexOf(s))
            }), { status: 200 });
          }
          case "/garden/saves/get": {
            const json = await req.json();
            let user = await auth.fetchAccount(json.name, json.pass);
            
            if(!user) return corsResponse(null, { status: 401 });

            let data = await db.fetch("garden") ?? { "player_data": {} };
            let pd = data.player_data[user.account.id] ?? { "saves": [null, null, null], "selected_slot": 0 }
            const save = pd.saves[pd.selected_slot];
            if(save == null) return corsResponse(null, { status: 404 });
            return corsResponse(JSON.stringify(save), { status: 200 });
          }
          case "/garden/saves/list": {
            const json = await req.json();
            let user = await auth.fetchAccount(json.name, json.pass);
            
            if(!user) return corsResponse(null, { status: 401 });

            let data = await db.fetch("garden") ?? { "player_data": {} };
            let pd = data.player_data[user.account.id] ?? { "saves": [null, null, null], "selected_slot": 0 }
            return corsResponse(JSON.stringify({ "saves": [
              {
                "exists": pd.saves[0] != null,
                "time": pd.saves[0] != null ? pd.saves[0].time : null
              },
              {
                "exists": pd.saves[1] != null,
                "time": pd.saves[1] != null ? pd.saves[1].time : null
              },
              {
                "exists": pd.saves[2] != null,
                "time": pd.saves[2] != null ? pd.saves[2].time : null
              }
            ], "selected_slot": pd.selected_slot}), { status: 200 });
          }
          case "/garden/saves/setSlot": {
            const json = await req.json();
            let user = await auth.fetchAccount(json.name, json.pass);
            
            if(!user) return corsResponse(null, { status: 401 });
            if(json.save_slot < 0 || json.save_slot > 3) return corsResponse(null, { status: 400 });

            let data = await db.fetch("garden") ?? { "player_data": {} };
            let pd = data.player_data[user.account.id] ?? { "saves": [null, null, null], "selected_slot": 0 }
            pd.selected_slot = json.save_slot;

            return corsResponse(null, { status: 200 });
          }

          case "/poll/fromID": {
            const id = req_url.searchParams.get("id");
            if(!id) return corsResponse(null, { status: 400 });
            const found_poll = poll.polls.find(p => p.id == id);

            if(!found_poll) return corsResponse(null, { status: 404 });
            return corsResponse(JSON.stringify(await poll.serializePoll(found_poll)));
          }
          case "/poll/fromAuthor": {
            const id = req_url.searchParams.get("id");
            if(!id) return corsResponse(null, { status: 400 });
            const found_polls = poll.getPollsByID(id);

            if(found_polls.length == 0) return corsResponse(null, { status: 404 });
            const formatted = await Promise.all(found_polls.map(p => poll.serializePoll(p)));
            return corsResponse(JSON.stringify(formatted));
          }
          case "/poll/create": {
            let json = await req.json();
            let user = await auth.fetchAccount(json.name, json.pass);
            if(!user) return corsResponse(null, { status: 401 });

            let labels = json.labels.map((l: string, i: number) => l == "" ? `choice ${i}` : l);
            const p = PollWizard.pollFromClient(
              json.title || "untitled poll",
              user.account.id,
              json.length || 60000,
              labels
            );

            poll.createPoll(p);

            return corsResponse(JSON.stringify(await poll.serializePoll(p)), { status: 201 }); 
          }
          case "/poll/vote": {
            let json = await req.json();
            let user = await auth.fetchAccount(json.name, json.pass);
            if(!user) return corsResponse(null, { status: 401 });

            const v = poll.voteOnPoll(json.id, {
              voter: user.account.id,
              weight: 1
            } as Vote, json.option);

            if(!v) return corsResponse(null, { status: 400 })
            const p = poll.polls.find(p => p.id == json.id);
            if(!p) return corsResponse(null, { status: 404 })

            return corsResponse(JSON.stringify(await poll.serializePoll(p)), { status: 200 }); 
          }
          case "/poll/checkVoteStatus": {
            let json = await req.json();
            let user = await auth.fetchAccount(json.name, json.pass);
            if(!user) return corsResponse(null, { status: 401 });

            const p = poll.polls.find(p => p.id == json.id);
            if(!p) return corsResponse(null, { status: 404 })

              return corsResponse(JSON.stringify({
                "vote": await poll.getVoterVoteOnPoll(p, user.account.id)
              }), { status: 200 }); 
          }
            
          case "/puzzle/validateStage1Password": {
            let json = await req.json(); 
            return corsResponse(JSON.stringify({"isValid": btoa(json.pass) == "cGEkJHcwcmQ="}), { status: 200 });
          }
          case "/puzzle/getStage1Clue": return corsResponse(JSON.stringify({"clue": asciiToHex(generateRandomString(Math.floor(Math.random()*15)) + " /stage1 " + generateRandomString(Math.floor(Math.random()*15)))}), { status: 200 });
          case "/puzzle/getStage2Clue": {
            const path = "src/res/stage-2.pdf";
            const file = Bun.file(path)
            const filename = path.split("/").pop();
            return corsResponse(file, {
              headers: {
                "Content-Type": "application/octet-stream",
                "Content-Disposition": `attachment; filename="${filename}"`,
                "Content-Length": String(file.size),
              },
            });
          }
          case "/puzzle/getStage2Transcript": {
            const path = "src/res/stage-2.txt";
            const file = Bun.file(path)
            const filename = path.split("/").pop();
            return corsResponse(file, {
              headers: {
                "Content-Type": "application/octet-stream",
                "Content-Disposition": `attachment; filename="${filename}"`,
                "Content-Length": String(file.size),
              },
            });
          }
          case "/puzzle/validateStage2Poem": {
            let json = await req.json(); 
            let success = validatePoem(json.poem);
            let key = generateRandomString(5);
            let all_keys = await db.fetch("stage2Keys") || [];
            all_keys.push(key);
            db.modify('stage2Keys', all_keys);
            return corsResponse(JSON.stringify({"isValid": success, "key": key}), { status: 200 });
          }
          case "/puzzle/validateStage2Key": {
            let json = await req.json(); 
            let all_keys = await db.fetch("stage2Keys") || [];
            return corsResponse(JSON.stringify({"isValid": all_keys.includes(json.key)}), { status: 200 });
          }

          case "/health": return corsResponse("OK"); 
          default: // dynamic route endpoints
            if(url.startsWith("/file/fetch/")) {
              let file_name = "public/" + url.split("fetch/")[1]
              let is_protected = await directoryIsProtected(`/${file_name.split("/")[1]}`);
              let pass = req.url.split("?")[1]?.split("password=")[1] || "";
              if(is_protected) {
                if(pass !== is_protected.split(";")[1]) return corsResponse(null, { status: 403 })
              }
                
              let file = Bun.file(file_name)
              if(await file.exists()) return corsResponse(file);
              else return corsResponse(null, { status: 400 });
            } 
            return corsResponse("endpoint not found", { status: 404 }); // serve error page
        };
      case "":
        let staticResponse = await serveStaticIfAllowed(url);
        if (staticResponse) return staticResponse;
        switch (url) {
          case "/": return corsResponse(Bun.file("src/pages/index.html"), { headers: { "Content-Type": "text/html" } });
          case "/files": { 
            if(!disabled_features.includes("files")) return corsResponse(Bun.file("src/pages/files.html"), { headers: { "Content-Type": "text/html" } }); 
            else return corsResponse(Bun.file("src/pages/error.html"), { status: 404, headers: { "Content-Type": "text/html" } });
          }
          case "/chat": { 
            if(!disabled_features.includes("chat")) return corsResponse(Bun.file("src/pages/chat.html"), { headers: { "Content-Type": "text/html" } }); 
            else return corsResponse(Bun.file("src/pages/error.html"), { status: 404, headers: { "Content-Type": "text/html" } });
          }
          case "/gambling": { 
            if(!disabled_features.includes("gambling")) return corsResponse(Bun.file("src/pages/gambling.html"), { headers: { "Content-Type": "text/html" } }); 
            else return corsResponse(Bun.file("src/pages/error.html"), { status: 404, headers: { "Content-Type": "text/html" } });
          }
          case "/music": { 
            if(!disabled_features.includes("music")) return corsResponse(Bun.file("src/pages/music.html"), { headers: { "Content-Type": "text/html" } }); 
            else return corsResponse(Bun.file("src/pages/error.html"), { status: 404, headers: { "Content-Type": "text/html" } });
          }
          case "/garden": { 
            if(!disabled_features.includes("garden")) return corsResponse(Bun.file("src/pages/garden/garden.html"), { headers: { "Content-Type": "text/html" } }); 
            else return corsResponse(Bun.file("src/pages/error.html"), { status: 404, headers: { "Content-Type": "text/html" } });
          }

          case "/counterbottom": {
            return corsResponse(Bun.file("src/pages/counterbottom/index.html"), { headers: { "Content-Type": "text/html" } })
          }

          case "/archive": return corsResponse(Bun.file("src/pages/archive.html"), { headers: { "Content-Type": "text/html" } }); 

          case "/mini/particles": return corsResponse(Bun.file("src/pages/mini/particles/particles.html"), { headers: { "Content-Type": "text/html" } }); 
          case "/mini/polls": return corsResponse(Bun.file("src/pages/mini/polls/polls.html"), { headers: { "Content-Type": "text/html" } }); 
          case "/mini/cellularautomata": return corsResponse(Bun.file("src/pages/mini/cellularautomaton/ca.html"), { headers: { "Content-Type": "text/html" } }); 
          case "/mini/esotericbattlegrounds": return corsResponse(Bun.file("src/pages/mini/esotericbattler/index.html"), { headers: { "Content-Type": "text/html" } }); 

          case "/archive/emulator": return corsResponse(Bun.file("src/pages/mini/emulator/emulator.html"), { headers: { "Content-Type": "text/html" } }); 
          case "/archive/sand": return corsResponse(Bun.file("src/pages/mini/sand/sand.html"), { headers: { "Content-Type": "text/html" } }); 
          case "/archive/milsim": return corsResponse(Bun.file("src/pages/mini/milsim/milsim.html"), { headers: { "Content-Type": "text/html" } }); 
          case "/archive/logclicker": return corsResponse(Bun.file("src/pages/mini/logclicker/clicker.html"), { headers: { "Content-Type": "text/html" } }); 
          case "/archive/game": return corsResponse(Bun.file("src/pages/game/game.html"), { headers: { "Content-Type": "text/html" } }); 
          case "/archive/thelongwalk": return corsResponse(Bun.file("src/pages/mini/thelongwalk/walk.html"), { headers: { "Content-Type": "text/html" } });
          case "/archive/mmo": return corsResponse(Bun.file("src/pages/mmo.html"), { headers: { "Content-Type": "text/html" } })

          case "/admin": return corsResponse(Bun.file("src/pages/admin.html"), { headers: { "Content-Type": "text/html" } });
          case "/credits": return corsResponse(Bun.file("src/pages/credits.html"), { headers: { "Content-Type": "text/html" } });

          case "/stage1": return corsResponse(Bun.file("src/pages/puzzle/stage1.html"), { headers: { "Content-Type": "text/html" } });
          case "/stage2": return corsResponse(Bun.file("src/pages/puzzle/stage2.html"), { headers: { "Content-Type": "text/html" } });

          case "/ai": return corsResponse(Bun.file("src/res/ai.txt"), { headers: { "Content-Type": "text/plain" } });
      
          default:
            return corsResponse(Bun.file("src/pages/error.html"), { status: 404, headers: { "Content-Type": "text/html" } });
        };
      case "professional": 
        let staticResponse_2 = await serveStaticIfAllowed(url);
        if (staticResponse_2) return staticResponse_2;
        return corsResponse("really professional website", {
          headers: { "Content-Type": "text/html" },
        });
      default: // hosted websites & errors
        let index = Bun.file(`public/${subdomain}/index.html`);
        if(await index.exists() && await db.fetch(`/${subdomain}_hosting`)) {
          if(url == "/") {
            return corsResponse(index, {
              headers: { "Content-Type": "text/html" },
            });
          } else {
            let file = Bun.file(`public/${subdomain}/${url}`);
            if(await file.exists()) {
              return corsResponse(file);
            } else {
              return corsResponse(Bun.file("src/pages/error.html"), {
                headers: { "Content-Type": "text/html" },
              });
            }
          }
        } else {
          const staticResponse = await serveStaticIfAllowed(url);
          if (staticResponse) return staticResponse;
          return corsResponse(Bun.file("src/pages/error.html"), {
            headers: { "Content-Type": "text/html" },
          });
        };
    };
  },
  maxRequestBodySize: 500000000, // 500mb hard upload limit (limited to 50mb clientside)

websocket: {
  data: {} as { source: string },

  open(ws) {
    switch (ws.data.source) {
      case "/chat/live": chat.register(ws); break;
      
      case "/game/live": game.createSingleplayerConnection(ws); break;

      case "/mmo/live": mmo.connect(ws); break;

      default: websockets.push(ws);
    }
  },

  async message(ws, message) {
    switch (ws.data.source) {
      case "/chat/live": chat.pipe(JSON.parse(message).id, ws, message); break;

      case "/game/live": await game.onMessage(ws, message); break;

      case "/gambling/live": casino.handleMessage(ws, message); break;

      case "/mmo/live": await mmo.routeIncomingData(ws, message); break;

      default:
        ws.send("where u come from :-(");
    }
  },

  close(ws) {
    switch (ws.data.source) {
      case "/chat/live": chat.deregister(ws); break;

      case "/gambling/live": casino.handleDisconnect(ws); break;
  
      case "/game/live": game.onClose(ws); break;

      case "/mmo/live": mmo.disconnect(ws); break;
    }
  },

  drain(ws) {
    // optional backpressure handling
  },
} as const
});

log.log("server started :33", "SERVER")
await update_stats();
setInterval(async () => {
  await update_stats();
}, 2500)