import {Inject,Injectable} from "@nestjs/common";
import type {Pool} from "pg";
import {DATABASE} from "../../../core/infrastructure/database.module";
import {SessionService} from "../../cg-01-identity-access/application/session.service";
import {BranchSourceFacade} from "../../cg-02-foundation-structure/application/branch-source.facade";
/** U33 original voucher dashboard is a root-scoped projection of the one CG09 voucher.
 * Counts are derived from real records, never sample values or future masters.
 */
@Injectable()
export class FinanceVoucherDashboardService{
 constructor(@Inject(DATABASE)private readonly db:Pool,private readonly sessions:SessionService,
  private readonly branches:BranchSourceFacade){}
 async summary(bearer:string){
  const actor=await this.sessions.requireAction(bearer,"finance.vouchers.view");
  const scope=await this.branches.financeReportScope(bearer,"finance.vouchers.view");
  const totalsRead=this.db.query<{total:number;pending:number;approved:number;
   rejected:number;paid:number;posted:number;draft:number;returned:number;approvedOnly:number;paymentRequested:number;paidOnly:number;totalMinor:string;pendingMinor:string;
   approvedMinor:string;paidMinor:string;duePaymentMinor:string;lastUpdated:string|null}>(`
   SELECT count(*)::int AS total,
    count(*) FILTER(WHERE status='SUBMITTED')::int AS pending,
    count(*) FILTER(WHERE status IN('APPROVED','PAYMENT_REQUESTED','PAID_VERIFIED','POSTED'))::int AS approved,
    count(*) FILTER(WHERE status='REJECTED')::int AS rejected,
    count(*) FILTER(WHERE status IN('PAID_VERIFIED','POSTED') AND voucher_type IN('PAYMENT','CONTRA'))::int AS paid,
    count(*) FILTER(WHERE status='POSTED')::int AS posted,
    count(*) FILTER(WHERE status='DRAFT')::int AS draft,
    count(*) FILTER(WHERE status='RETURNED')::int AS returned,
    count(*) FILTER(WHERE status='APPROVED')::int AS "approvedOnly",
    count(*) FILTER(WHERE status='PAYMENT_REQUESTED')::int AS "paymentRequested",
    count(*) FILTER(WHERE status='PAID_VERIFIED')::int AS "paidOnly",
    COALESCE(sum(total_minor),0)::text AS "totalMinor",
    COALESCE(sum(total_minor) FILTER(WHERE status='SUBMITTED'),0)::text AS "pendingMinor",
    COALESCE(sum(total_minor) FILTER(WHERE status IN('APPROVED','PAYMENT_REQUESTED','PAID_VERIFIED','POSTED')),0)::text AS "approvedMinor",
    COALESCE(sum(total_minor) FILTER(WHERE status IN('PAID_VERIFIED','POSTED') AND voucher_type IN('PAYMENT','CONTRA')),0)::text AS "paidMinor",COALESCE(sum(total_minor) FILTER(WHERE status IN('APPROVED','PAYMENT_REQUESTED') AND voucher_type='PAYMENT'),0)::text AS "duePaymentMinor",max(updated_at)::text AS "lastUpdated"
   FROM finance_voucher WHERE root_realm_id=$1
     AND ($2::boolean OR branch_id=ANY($3::uuid[]))`,
   [actor.realmId,scope.all,scope.branchRefs]);
  const monthsRead=this.db.query<{month:string;count:number;totalMinor:string}>(`
   SELECT to_char(date_trunc('month',posting_date),'YYYY-MM') AS month,
    count(*)::int AS count,COALESCE(sum(total_minor),0)::text AS "totalMinor"
   FROM finance_voucher
   WHERE root_realm_id=$1 AND posting_date>=date_trunc('year',(now() AT TIME ZONE 'Asia/Kolkata')::date)-interval '1 year'
     AND posting_date<date_trunc('year',(now() AT TIME ZONE 'Asia/Kolkata')::date)+interval '1 year'
     AND ($2::boolean OR branch_id=ANY($3::uuid[]))
   GROUP BY date_trunc('month',posting_date)
   ORDER BY date_trunc('month',posting_date)`,[actor.realmId,scope.all,scope.branchRefs]);
  const expenseRead=this.db.query<{category:string;count:number;totalMinor:string}>(`
   SELECT g.name AS category,count(*)::int AS count,
    COALESCE(sum(v.total_minor),0)::text AS "totalMinor"
   FROM finance_voucher v JOIN finance_account a
      ON a.id=v.debit_account_id AND a.root_realm_id=v.root_realm_id
    JOIN account_group g ON g.id=a.group_id AND g.root_realm_id=v.root_realm_id
   WHERE v.root_realm_id=$1 AND v.voucher_type='EXPENSE'
     AND ($2::boolean OR v.branch_id=ANY($3::uuid[]))
   GROUP BY g.id,g.name ORDER BY sum(v.total_minor) DESC,g.name LIMIT 8`,
   [actor.realmId,scope.all,scope.branchRefs]);
  const periodRead=this.db.query<{period:string;total:number;pending:number;approved:number;rejected:number;paid:number;totalMinor:string;draft:number;returned:number;approvedOnly:number;paymentRequested:number;paidOnly:number;posted:number}>(`
    SELECT to_char(date_trunc('month',posting_date),'YYYY-MM') AS period,count(*)::int AS total,
     count(*) FILTER(WHERE status='SUBMITTED')::int AS pending,
     count(*) FILTER(WHERE status IN('APPROVED','PAYMENT_REQUESTED','PAID_VERIFIED','POSTED'))::int AS approved,
     count(*) FILTER(WHERE status='REJECTED')::int AS rejected,
     count(*) FILTER(WHERE status='DRAFT')::int AS draft,count(*) FILTER(WHERE status='RETURNED')::int AS returned,
     count(*) FILTER(WHERE status='APPROVED')::int AS "approvedOnly",count(*) FILTER(WHERE status='PAYMENT_REQUESTED')::int AS "paymentRequested",
     count(*) FILTER(WHERE status='PAID_VERIFIED')::int AS "paidOnly",count(*) FILTER(WHERE status='POSTED')::int AS posted,
     count(*) FILTER(WHERE status IN('PAID_VERIFIED','POSTED') AND voucher_type IN('PAYMENT','CONTRA'))::int AS paid,
     COALESCE(sum(total_minor),0)::text AS "totalMinor"
    FROM finance_voucher WHERE root_realm_id=$1 AND ($2::boolean OR branch_id=ANY($3::uuid[]))
     AND posting_date>=date_trunc('month',(now() AT TIME ZONE 'Asia/Kolkata')::date)-interval '1 month'
     AND posting_date<date_trunc('month',(now() AT TIME ZONE 'Asia/Kolkata')::date)+interval '1 month'
    GROUP BY 1`,[actor.realmId,scope.all,scope.branchRefs]);
  const categoryPeriodsRead=this.db.query<{period:string;category:string;count:number;totalMinor:string}>(`
    SELECT to_char(date_trunc('month',v.posting_date),'YYYY-MM') AS period,g.name AS category,count(*)::int AS count,COALESCE(sum(v.total_minor),0)::text AS "totalMinor"
    FROM finance_voucher v JOIN finance_account a ON a.id=v.debit_account_id AND a.root_realm_id=v.root_realm_id
    JOIN account_group g ON g.id=a.group_id AND g.root_realm_id=v.root_realm_id
    WHERE v.root_realm_id=$1 AND v.voucher_type='EXPENSE' AND ($2::boolean OR v.branch_id=ANY($3::uuid[]))
     AND v.posting_date>=date_trunc('month',(now() AT TIME ZONE 'Asia/Kolkata')::date)-interval '1 month' AND v.posting_date<date_trunc('month',(now() AT TIME ZONE 'Asia/Kolkata')::date)+interval '1 month'
    GROUP BY 1,g.id,g.name ORDER BY 1,sum(v.total_minor) DESC,g.name`,[actor.realmId,scope.all,scope.branchRefs]);
  const [totals,months,expense,periods,categoryPeriods]=await Promise.all([totalsRead,monthsRead,expenseRead,periodRead,categoryPeriodsRead]);
  const current=new Date(Date.now()+19800000);const rollingStart=new Date(Date.UTC(current.getUTCFullYear(),current.getUTCMonth()-11,1)).toISOString().slice(0,7);const rollingEnd=current.toISOString().slice(0,7);
  return {cards:totals.rows[0],monthly:months.rows.filter(m=>m.month>=rollingStart&&m.month<=rollingEnd),calendarMonthly:months.rows,categories:expense.rows,periods:periods.rows,categoryPeriods:categoryPeriods.rows,
   updatedFrom:"ORIGINAL_FINANCE_VOUCHERS"};
 }
}
