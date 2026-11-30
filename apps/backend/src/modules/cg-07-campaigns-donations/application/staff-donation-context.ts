import type {PoolClient} from "pg";
import type {VerifiedFoundationActor} from "../../cg-01-identity-access/public-api";

/** Internal-only context, never deserialized from a public request. */
export type StaffDonationContext=Readonly<{
 actor:VerifiedFoundationActor;
 assertScope:(tx:PoolClient,branch:string|null)=>Promise<void>;
 audit:(tx:PoolClient,action:"create"|"link"|"lookup",number:string)=>Promise<void>;
}>;
