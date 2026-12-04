import type {Pool,PoolClient} from "pg";
import type {VerifiedFoundationActor} from "../../cg-01-identity-access/public-api";

export type VoucherEmployee={name:string;employeeCode:string;department:string|null;designation:string};
/** Own active employment only. The finance owner verifies its existing permission
 * before calling this projection; no arbitrary employee IDs or HR private data.
 * Null is valid for administrators without an active employee assignment. */
export async function currentVoucherEmployee(db:Pool|PoolClient,actor:VerifiedFoundationActor):Promise<VoucherEmployee|null>{
 const result=await db.query<VoucherEmployee>(`SELECT app.legal_name AS name,e.employee_code AS "employeeCode",d.name AS department,a.designation
 FROM hr_employee e
 JOIN hr_employee_application app ON app.root_realm_id=e.root_realm_id AND app.id=e.application_id AND app.state='ACTIVE'
 JOIN hr_employment_assignment a ON a.root_realm_id=e.root_realm_id AND a.employee_id=e.id
 JOIN branch b ON b.root_realm_id=a.root_realm_id AND b.id=a.branch_ref AND b.status='ACTIVE'
 JOIN account ac ON ac.id=e.account_ref AND ac.realm_id=e.root_realm_id AND ac.status='ACTIVE'
 LEFT JOIN department d ON d.root_realm_id=a.root_realm_id AND d.id=a.department_ref
 WHERE e.root_realm_id=$1 AND e.account_ref=$2 AND e.status IN('ACTIVE','PROBATION')
 AND a.valid_from<=(now() AT TIME ZONE 'Asia/Kolkata')::date
 AND (a.valid_to IS NULL OR a.valid_to>(now() AT TIME ZONE 'Asia/Kolkata')::date)
 LIMIT 2`,[actor.realmId,actor.accountId]);
 return result.rows.length===1?result.rows[0]:null;
}
