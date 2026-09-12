import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, FileDown, FileSpreadsheet, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DataTable, Loading, Module } from "@/components/shared-ui";
import { getReportsData } from "@/lib/people-data";
import { downloadOfficialReport } from "@/lib/official-pdf";

type ReportKind = "attendance" | "lateness" | "positive" | "violations" | "cases" | "student" | "monthly" | "teachers";
const labels: Record<ReportKind,string>={attendance:"تقرير الغياب",lateness:"تقرير التأخر",positive:"تقرير السلوك الإيجابي",violations:"تقرير المخالفات",cases:"تقرير الإحالات",student:"التقرير الشامل للطالب",monthly:"التقرير الشهري للطالب",teachers:"تقرير تفاعل المعلمين"};
const monthLabel=(month:string)=>month?new Intl.DateTimeFormat("ar-SA",{month:"long",year:"numeric"}).format(new Date(`${month}-01T00:00:00`)):"—";
function termLabel(month:string){const m=Number(month.slice(5,7));if(!m)return "—";if(m>=8&&m<=11)return "الفصل الدراسي الأول";if(m===12||m<=3)return "الفصل الدراسي الثاني";return "الفصل الدراسي الثالث";}

export function DetailedReportsView(){
  const query=useQuery({queryKey:["detailed-reports"],queryFn:getReportsData});
  const [kind,setKind]=useState<ReportKind>("attendance");
  const [studentId,setStudentId]=useState("all");
  const [classId,setClassId]=useState("all");
  const data=query.data;
  const students=useMemo(()=>data?.students.filter(s=>(classId==="all"||s.class_id===classId))??[],[data,classId]);
  const studentName=(id:string)=>data?.students.find(s=>s.id===id)?.full_name??"—";
  const className=(id:string|null)=>data?.classes.find(c=>c.id===id)?.name??"—";
  const include=(id:string)=>studentId==="all"?students.some(s=>s.id===id):id===studentId;
  const [from,setFrom]=useState("");
  const [to,setTo]=useState("");
  const [month,setMonth]=useState(()=>new Date().toISOString().slice(0,7));
  const monthly=kind==="monthly"||kind==="teachers";
  const inMonth=(date:string)=>date.slice(0,7)===month;
  const inRange=(date:string)=>monthly?inMonth(date):((!from||date.slice(0,10)>=from)&&(!to||date.slice(0,10)<=to));
  const duration=(total:number)=>{const h=Math.floor(total/60);return h?`${h} ساعة و${total%60} دقيقة`:`${total} دقيقة`;};
  const report=useMemo(()=>{
    if(!data)return {headers:[] as string[],rows:[] as (string|number)[][],total:""};
    if(kind==="attendance"){const items=data.attendance.filter(r=>r.status!=="present"&&include(r.student_id)&&inRange(r.attendance_date));return{headers:["الطالب","الفصل","التاريخ","نوع العذر","نوع الغياب","الحصة","درجة الحسم","الملاحظات"],rows:items.map(r=>[studentName(r.student_id),className(r.class_id),r.attendance_date,r.status==="excused"?"بعذر":"بدون عذر",(r.absence_type??"full_day")==="period"?"حصة دراسية":"يوم كامل",r.period_number?`الحصة ${r.period_number}`:"—",r.deduction_points??0,r.reason??"—"]),total:`إجمالي الغياب: ${items.length} · بعذر: ${items.filter(r=>r.status==="excused").length} · بدون عذر: ${items.filter(r=>r.status==="absent").length} · مجموع الحسم: ${items.reduce((s,r)=>s+(r.deduction_points??0),0)}`};}
    if(kind==="lateness"){const items=data.lateness.filter(r=>include(r.student_id)&&inRange(r.late_date));return{headers:["الطالب","الفصل","التاريخ","نوع العذر","نوع التأخر","الحصة","مدة التأخر","درجة الحسم","الملاحظات"],rows:items.map(r=>[studentName(r.student_id),className(r.class_id),r.late_date,r.excused?"بعذر":"بدون عذر",r.late_type==="class"?"عن حصة":"عن الطابور",r.period_number?`الحصة ${r.period_number}`:"—",duration(r.minutes_late),r.deduction_points??0,r.reason??"—"]),total:`إجمالي التأخر: ${items.length} · بعذر: ${items.filter(r=>r.excused).length} · بدون عذر: ${items.filter(r=>!r.excused).length} · المدة: ${duration(items.reduce((s,r)=>s+r.minutes_late,0))} · مجموع الحسم: ${items.reduce((s,r)=>s+(r.deduction_points??0),0)}`};}
    if(kind==="positive"){const items=data.positives.filter(r=>include(r.student_id)&&inRange(r.awarded_at));return{headers:["الطالب","السلوك","النقاط","التاريخ"],rows:items.map(r=>[studentName(r.student_id),r.category,r.points,r.awarded_at.slice(0,10)]),total:`عدد السجلات: ${items.length} · مجموع النقاط: ${items.reduce((s,r)=>s+r.points,0)}`};}
    if(kind==="violations"){const items=data.violations.filter(r=>include(r.student_id)&&inRange(r.occurred_at));return{headers:["الطالب","المخالفة","الدرجة","درجة الحسم","الحالة","التاريخ"],rows:items.map(r=>[studentName(r.student_id),r.category,r.violation_degree??"—",r.deduction_points??0,r.status,r.occurred_at.slice(0,10)]),total:`إجمالي المخالفات: ${items.length} · مجموع الحسم: ${items.reduce((s,r)=>s+(r.deduction_points??0),0)}`};}
    if(kind==="cases"){const items=data.cases.filter(r=>include(r.student_id)&&inRange(r.occurred_at));return{headers:["الطالب","نوع الحالة","سبب الإحالة","المعلم المحيل","الحالة","التاريخ"],rows:items.map(r=>[studentName(r.student_id),r.case_type,r.referral_reason??r.title,r.profiles?.full_name??"—",r.status,r.occurred_at.slice(0,10)]),total:`إجمالي الإحالات: ${items.length} · المفتوحة: ${items.filter(r=>!["resolved","closed"].includes(r.status)).length}`};}
    const selected=students.filter(s=>studentId==="all"||s.id===studentId);return{headers:["الطالب","الفصل","الغياب بعذر","الغياب بدون عذر","مرات التأخر","مدة التأخر","النقاط الإيجابية","المخالفات","إجمالي الحسم"],rows:selected.map(s=>{const att=data.attendance.filter(r=>r.student_id===s.id&&r.status!=="present"&&inRange(r.attendance_date));const late=data.lateness.filter(r=>r.student_id===s.id&&inRange(r.late_date));const viol=data.violations.filter(r=>r.student_id===s.id&&inRange(r.occurred_at));const deduction=att.reduce((sum,r)=>sum+(r.deduction_points??0),0)+late.reduce((sum,r)=>sum+(r.deduction_points??0),0)+viol.reduce((sum,r)=>sum+(r.deduction_points??0),0);return[s.full_name,className(s.class_id),att.filter(r=>r.status==="excused").length,att.filter(r=>r.status==="absent").length,late.length,duration(late.reduce((sum,r)=>sum+r.minutes_late,0)),data.positives.filter(r=>r.student_id===s.id&&inRange(r.awarded_at)).reduce((sum,r)=>sum+r.points,0),viol.length,deduction];}),total:`عدد الطلاب: ${selected.length}`};
  },[data,kind,studentId,students,from,to]);
  async function excel(){const XLSX=await import("xlsx");const sheet=XLSX.utils.aoa_to_sheet([report.headers,...report.rows]);const book=XLSX.utils.book_new();XLSX.utils.book_append_sheet(book,sheet,"التقرير");XLSX.writeFile(book,`${labels[kind]}.xlsx`);}
  async function pdf(){const {jsPDF}=await import("jspdf");const autoTable=(await import("jspdf-autotable")).default;const doc=new jsPDF({orientation:"landscape"});const bytes=new Uint8Array(await(await fetch("/fonts/NotoNaskhArabic-Regular.ttf")).arrayBuffer());let binary="";bytes.forEach(b=>binary+=String.fromCharCode(b));doc.addFileToVFS("ArabicPdf.ttf",btoa(binary));doc.addFont("ArabicPdf.ttf","Tajawal","normal");doc.setFont("Tajawal");doc.text(labels[kind],280,14,{align:"right"});autoTable(doc,{head:[report.headers],body:report.rows,styles:{font:"Tajawal",halign:"right"}});doc.save(`${labels[kind]}.pdf`);}
  if(query.isLoading)return <Loading/>;
  return <Module title="التقارير التفصيلية" subtitle="تقارير مستقلة للغياب والتأخر والسلوك والمخالفات، حسب الطالب أو الفصل">
    <div className="mb-5 grid gap-3 rounded-lg border bg-card p-4 md:grid-cols-3"><div><Label>نوع التقرير</Label><Select value={kind} onValueChange={v=>setKind(v as ReportKind)}><SelectTrigger className="mt-2"><SelectValue/></SelectTrigger><SelectContent>{Object.entries(labels).map(([v,l])=><SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent></Select></div><div><Label>الفصل</Label><Select value={classId} onValueChange={v=>{setClassId(v);setStudentId("all")}}><SelectTrigger className="mt-2"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">كل الفصول</SelectItem>{data?.classes.map(c=><SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select></div><div><Label>الطالب</Label><Select value={studentId} onValueChange={setStudentId}><SelectTrigger className="mt-2"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">كل الطلاب</SelectItem>{students.map(s=><SelectItem key={s.id} value={s.id}>{s.full_name}</SelectItem>)}</SelectContent></Select></div></div>
    <div className="mb-4 flex flex-wrap items-center gap-2"><Button onClick={excel}><FileSpreadsheet/> Excel</Button><Button variant="outline" onClick={pdf}><FileDown/> PDF</Button><Button variant="outline" onClick={()=>window.print()}><Printer/> طباعة</Button><Label>من تاريخ</Label><input type="date" className="h-9 rounded-md border bg-background px-2" value={from} onChange={e=>setFrom(e.target.value)}/><Label>إلى تاريخ</Label><input type="date" className="h-9 rounded-md border bg-background px-2" value={to} onChange={e=>setTo(e.target.value)}/><span className="mr-auto font-bold">{report.total}</span></div>
    <DataTable headers={report.headers} rows={report.rows}/>
  </Module>;
}