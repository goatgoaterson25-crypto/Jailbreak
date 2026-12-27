
import { S3Client, PutObjectCommand, GetObjectCommand, HeadObjectCommand,
  PutBucketCorsCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export const bucket=()=>process.env.TIGRIS_BUCKET_NAME || "jailbreak";
export function tigris(){
  const accessKeyId=process.env.AWS_ACCESS_KEY_ID;
  const secretAccessKey=process.env.AWS_SECRET_ACCESS_KEY;
  if(!accessKeyId||!secretAccessKey)throw Error("Tigris credentials missing");
  return new S3Client({
    region:process.env.AWS_REGION||"auto",
    endpoint:process.env.AWS_ENDPOINT_URL_S3||"https://t3.storage.dev",
    credentials:{accessKeyId,secretAccessKey},
    forcePathStyle:true,
    requestChecksumCalculation:"WHEN_REQUIRED",
    responseChecksumValidation:"WHEN_REQUIRED"
  });
}
let cors:Promise<unknown>|undefined;
export function ensureCors(){
  if(!cors)cors=tigris().send(new PutBucketCorsCommand({
    Bucket:bucket(),CORSConfiguration:{CORSRules:[{
      AllowedOrigins:["https://jailbreak-two.vercel.app"],
      AllowedMethods:["PUT","GET","HEAD"],AllowedHeaders:["*"],
      ExposeHeaders:["ETag","Content-Range","Accept-Ranges"],MaxAgeSeconds:3600
    }]}
  })).catch(e=>{cors=undefined;throw e});
  return cors;
}
export async function uploadUrl(key:string,type:string){
  return getSignedUrl(tigris(),new PutObjectCommand({
    Bucket:bucket(),Key:key,ContentType:type
  }),{expiresIn:900});
}
export async function head(key:string){
  return tigris().send(new HeadObjectCommand({Bucket:bucket(),Key:key}));
}
export async function readUrl(key:string){
  return getSignedUrl(tigris(),new GetObjectCommand({Bucket:bucket(),Key:key}),{expiresIn:3600});
}
export const mediaUrl=(key:string)=>"/api/media?key="+encodeURIComponent(key);
