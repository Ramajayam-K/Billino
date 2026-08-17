import { formatDate, formatMoney } from "@/components/dues/dues-ui";
import type { DueLedgerRow } from "@/types/dues";
export function DueLedgerTable({ rows }: { rows:DueLedgerRow[] }) {
 if(!rows.length)return <div className="grid min-h-44 place-items-center p-6 text-center"><div><p className="text-sm font-semibold">No ledger activity</p><p className="mt-1 text-xs text-slate-400">Transactions will appear here.</p></div></div>;
 return <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-[10px]"><thead className="bg-slate-50 text-slate-500 dark:bg-slate-900"><tr><Th>Date</Th><Th>Transaction</Th><Th>Reference</Th><Th>Debit</Th><Th>Credit</Th><Th>Balance</Th></tr></thead><tbody>{rows.map((r,i)=><tr key={`${r.occurred_at}-${r.reference}-${i}`} className="border-t border-slate-100 dark:border-slate-800"><Td>{formatDate(r.occurred_at)}</Td><Td>{r.transaction_type}</Td><Td>{r.reference??"—"}</Td><Td>{Number(r.debit)>0?formatMoney(r.debit):"—"}</Td><Td>{Number(r.credit)>0?formatMoney(r.credit):"—"}</Td><Td className="font-medium">{formatMoney(r.balance)}</Td></tr>)}</tbody></table></div>;
}
function Th({children}:{children:React.ReactNode}){return <th className="px-3 py-2.5 font-medium">{children}</th>} function Td({children,className=""}:{children:React.ReactNode;className?:string}){return <td className={`px-3 py-2.5 ${className}`}>{children}</td>}
