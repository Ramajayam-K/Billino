import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireDueContext } from "@/services/dues/auth";

function csvCell(value: unknown) { const s=String(value??""); return `"${s.replace(/"/g,'""')}"`; }
export async function GET(request: Request){
 const context=await requireDueContext("read"); const url=new URL(request.url); const tab=url.searchParams.get("tab")==="suppliers"?"suppliers":"customers"; const supabase=await createClient();
 const common={p_shop_id:context.shopId,p_search:url.searchParams.get("query")||null,p_status:url.searchParams.get("status")||"all",p_date_from:url.searchParams.get("from")||null,p_date_to:url.searchParams.get("to")||null,p_offset:0,p_limit:5000};
 const {data,error}=await supabase.rpc(tab==="customers"?"billnivo_customer_due_list":"billnivo_supplier_due_list",common); if(error){console.error("Due export failed",error);return NextResponse.json({message:"Unable to export dues."},{status:500});}
 const rows=(data??[]) as Record<string,unknown>[]; const headers=tab==="customers"?["Customer","Mobile","Total Due","Overdue","Oldest Due","Last Payment","Status"]:["Supplier","Mobile","Total Payable","Overdue","Oldest Due","Last Payment","Status"];
 const keys=tab==="customers"?["customer_name","mobile","total_due","overdue_amount","oldest_due","last_payment","status"]:["supplier_name","mobile","total_payable","overdue_amount","oldest_due","last_payment","status"];
 const csv=[headers.map(csvCell).join(","),...rows.map(r=>keys.map(k=>csvCell(r[k])).join(","))].join("\n");
 return new NextResponse(csv,{headers:{"content-type":"text/csv; charset=utf-8","content-disposition":`attachment; filename="billnivo-${tab}-dues.csv"`}});
}
