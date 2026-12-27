
import { createFileRoute } from "@tanstack/react-router";
import { getSql } from "@/lib/db";
import { assertSameSiteRequest } from "@/lib/auth/isolation.server";
import { getSessionUser } from "@/lib/auth/verify.server";
import { verifyGuestIdentity } from "@/lib/guest-identity.server";
import { ensureCors,uploadUrl,head,mediaUrl } from "@/lib/tigris.server";

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const Route=createFileRoute("/api/tigris-upload")({
 server:{handlers:{POST:async({request})=>{
  try{
   assertSameSiteRequest();
   const user=await getSessionUser();
   const actor=user?.id || verifyGuestIdentity(request);
   if(!actor || !/^[a-zA-Z0-9_-]{1,80}$/.test(actor))
     return Response.json({error:"Sign in before uploading"},{status:401});
   const b=await request.json();
   const avatar=b.kind==="avatar";
   const size=Number(b.byteSize),type=String(b.contentType||"");
   const name=String(b.creatorName||"").trim().slice(0,40);
   const channel=String(b.channel||"").trim().slice(0,40);
   if(avatar && !user)return Response.json({error:"Sign in required"},{status:401});
   if(!avatar && (b.kind!=="clip" || !uuid.test(b.id) || !name || !channel))
     return Response.json({error:"Invalid clip metadata"},{status:400});
   if(!Number.isSafeInteger(size)||size<1||size>(avatar?2097152:157286400)
      ||(avatar?type!=="image/jpeg":!/^video\/[a-zA-Z0-9.+-]+$/.test(type)))
     return Response.json({error:"Invalid file type or size"},{status:400});
   const key=avatar?"avatars/"+actor:"clips/"+actor+"/"+b.id;
   if(b.action==="prepare"){
     await ensureCors();
     return Response.json({uploadUrl:await uploadUrl(key,type)},
       {headers:{"Cache-Control":"no-store"}});
   }
   if(b.action!=="complete")return Response.json({error:"Invalid action"},{status:400});
   const obj=await head(key);
   if(obj.ContentLength!==size || obj.ContentType!==type)
     return Response.json({error:"Uploaded file failed verification"},{status:400});
   const sql=await getSql(),url=mediaUrl(key),now=Date.now();
   if(avatar){
     await sql.query(`INSERT INTO jailbreak_profiles(creator_id,creator_name,avatar_url,updated_at)
       VALUES($1,$2,$3,$4) ON CONFLICT(creator_id) DO UPDATE SET
       creator_name=EXCLUDED.creator_name,avatar_url=EXCLUDED.avatar_url,updated_at=EXCLUDED.updated_at`,
       [actor,name,url,now]);
     return Response.json({avatarUrl:url});
   }
   const expiresAt=now+86400000;
   await sql.query(`INSERT INTO jailbreak_clips
     (id,creator_id,creator_name,channel,created_at,expires_at,video_url,content_type,byte_size)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT(id) DO NOTHING`,
     [b.id,actor,name,channel,now,expiresAt,url,type,size]);
   return Response.json({videoUrl:url,createdAt:now,expiresAt});
  }catch(e){
   console.error("Tigris upload",e);
   return Response.json({error:"Tigris upload failed"},{status:500});
  }
 }}}
});
