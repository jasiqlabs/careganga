import {createHash} from "node:crypto";
import {ServiceUnavailableException} from "@nestjs/common";
import type {PrivateObjectStorage} from "../infrastructure/private-object-storage";
type VerifiedAsset={status:string;object_version:string|null;object_key:string;size_bytes:string;expected_sha256:string;mime:string};
export async function readVerifiedBrandAsset(storage:PrivateObjectStorage,asset:VerifiedAsset){
 if(asset.status!=="VALIDATED"||!asset.object_version||!["image/png","image/jpeg"].includes(asset.mime)||!Number.isSafeInteger(Number(asset.size_bytes))||Number(asset.size_bytes)<1||Number(asset.size_bytes)>2097152)
  throw new ServiceUnavailableException("Approved Foundation branding asset unavailable.");
 const bytes=await storage.readVerifiedPrivateObject({objectKey:asset.object_key,objectVersion:asset.object_version,maxBytes:Number(asset.size_bytes)});
 if(bytes.length!==Number(asset.size_bytes)||createHash("sha256").update(bytes).digest("hex")!==asset.expected_sha256)
  throw new ServiceUnavailableException("Approved Foundation branding bytes could not be verified.");
 return {bytes,mime:asset.mime};
}
