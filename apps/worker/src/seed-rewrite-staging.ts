/** Explicit staging-only demo seed. Does not run on worker/API startup. */
import { db } from "./db";
import { createTbaClient } from "./providers/tba";
import { importTournaments } from "./jobs/tournaments";
import { importTournamentTeams } from "./jobs/tournament-teams";
import { importMatches } from "./jobs/matches";
import { createHash } from "node:crypto";

const eventKey="2026casnf";
const workspace=8033;
const uuid=(name:string)=>{const h=createHash("sha256").update(`lovat-rewrite-demo-v1:${name}`).digest("hex");return `${h.slice(0,8)}-${h.slice(8,12)}-4${h.slice(13,16)}-a${h.slice(17,20)}-${h.slice(20,32)}`;};
function assertStaging(){
 const url=new URL(process.env.DATABASE_URL??"");
 if(process.env.LOVAT_SEED_ENVIRONMENT!=="staging" || url.hostname!==process.env.LOVAT_SEED_DATABASE_HOST || String(url.port)!==process.env.LOVAT_SEED_DATABASE_PORT || !url.hostname || !url.port)throw new Error("Explicit verified staging database context is required");
}
assertStaging();
try{
 const tba=createTbaClient();
 await importTournaments(2026,2026,{db,tba});
 await importTournamentTeams(eventKey,{db,tba});
 await importMatches(eventKey,{db,tba});
 const own=await db.registeredTeam.findUniqueOrThrow({where:{number:workspace},select:{number:true}});
 const slots=await db.teamMatchData.findMany({where:{tournamentKey:eventKey,matchType:"QUALIFICATION",matchKey:{not:null}},orderBy:[{matchNumber:"asc"},{teamNumber:"asc"}],take:36});
 if(slots.length<6)throw new Error("Import the official event schedule before creating examples");
 await db.$transaction(async tx=>{
  for(let i=0;i<6;i++) await tx.scouter.upsert({where:{uuid:uuid(`scouter:${i}`)},update:{},create:{uuid:uuid(`scouter:${i}`),sourceTeamNumber:own.number,name:`Example Scout ${i+1} (demo)`}});
  for(let i=0;i<slots.length;i++){
   const slot=slots[i]!;
   await tx.scoutReport.upsert({where:{uuid:uuid(`report:${slot.key}`)},update:{},create:{
    uuid:uuid(`report:${slot.key}`),teamMatchKey:slot.key,startTime:new Date("2026-03-21T16:00:00Z"),notes:"EXAMPLE DATA — synthetic staging scouting observation. Not an official assessment of this team.",robotRoles:["SCORING"],driverAbility:2+i%4,scouterUuid:uuid(`scouter:${i%6}`),reliability:"UNVERIFIED",accuracy:70+i%20,beached:"NEITHER",defenseEffectiveness:i%4,feederTypes:[],intakeType:"GROUND",fieldTraversal:"TRENCH",scoresWhileMoving:i%2===0,disrupts:false,endgameClimb:"NOT_ATTEMPTED",autoClimb:"NOT_ATTEMPTED",
    events:{create:[{action:"START_SCORING",time:2,position:"NONE",points:0},{action:"STOP_SCORING",time:10,position:"NONE",points:0,quantity:8+i%8},{action:"START_SCORING",time:30,position:"NONE",points:0},{action:"STOP_SCORING",time:45,position:"NONE",points:0,quantity:18+i%12}]}
   }});
  }
  await tx.analysisRevision.upsert({where:{teamNumber:workspace},create:{teamNumber:workspace,revision:1n},update:{revision:{increment:1n}}});
 },{timeout:60000});
 console.log(JSON.stringify({environment:"staging",year:2026,eventKey,tournaments:await db.tournament.count({where:{seasonYear:2026}}),teams:await db.teamTournament.count({where:{tournamentKey:eventKey}}),matches:await db.match.count({where:{tournamentKey:eventKey}}),exampleScouters:6,exampleReports:await db.scoutReport.count({where:{scouter:{sourceTeamNumber:workspace},uuid:{in:slots.map(s=>uuid(`report:${s.key}`))}}})}));
}finally{await db.$disconnect();}
