
import { createFileRoute } from "@tanstack/react-router";
import { getSql } from "@/lib/db";
import { readUrl } from "@/lib/tigris.server";
export const Route=createFileRoute("/api/media")({
 server:{handlers:{GET:async({request})=>{
  try{
   const key=new URL(request.url).searchParams.get("key")||"";
   const clip=/^clips\/[a-zA-Z0-9_-]{1,80}\/[0-9a-f-]{36}$/i.test(key);
   const avatar=/^avatars\/[a-zA-Z0-9_-]{1,80}$/.test(key);
   if(!clip&&!avatar)return new Response(null,{status:400});
   const sql=await getSql();
   const url="/api/media?key="+encodeURIComponent(key);
   const rows=clip
    ?await sql.query("SELECT id FROM jailbreak_clips WHERE video_url=$1 AND expires_at>$2 LIMIT 1",[url,Date.now()])
    :await sql.query("SELECT creator_id FROM jailbreak_profiles WHERE avatar_url=$1 LIMIT 1",[url]);
   if(!rows.length)return new Response(null,{status:404});
   return new Response(null,{status:307,headers:{
     Location:await readUrl(key),"Cache-Control":"private, no-store"
   }});
  }catch(e){console.error("Tigris playback",e);return new Response(null,{status:502});}
 }}}
});
