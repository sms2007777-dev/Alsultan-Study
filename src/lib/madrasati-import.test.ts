import { describe, expect, it } from 'vitest';
import { buildMadrasatiImport, parseMadrasatiTable, parsePeriods, matchMadrasati } from './madrasati-import';
const header = ['م','اسم الطالب','الفصل','حصص الغياب','العذر'];
const rows = parseMadrasatiTable([header,[1,'أحمد محمد','الصف الأول الابتدائي - الأول ب','الأولى، الثانية، الرابعة','بدون عذر']]);
describe('غياب مدرستي', () => {
 it('يرسل غياب يوم كامل لكل طالب مهما كانت حصص الملف',()=>{const matched=matchMadrasati(rows,[{id:'1',full_name:'احمد محمد',class_id:'b',status:'active'}],[{id:'b',name:'أول ب',grades:{name:'الصف الأول'}}]);expect(buildMadrasatiImport('2026-12-20',matched)).toEqual({_date:'2026-12-20',_mode:'full_day',_rows:[{student_id:'1',excused:false}]});});
 it('يقرأ حصص الملف للمعاينة',()=>{expect(rows[0]?.periods).toEqual([1,2,4]);expect(rows[0]?.excused).toBe(false);});
 it('يميز العذر الصريح',()=>{expect(parseMadrasatiTable([header,[1,'طالب','فصل','الثالثة','بعذر']])[0]?.excused).toBe(true);});
 it('يطابق الاسم والصف والفصل معًا',()=>{const result=matchMadrasati(rows,[{id:'1',full_name:'احمد محمد',class_id:'b',status:'active'},{id:'2',full_name:'احمد محمد',class_id:'a',status:'active'}],[{id:'b',name:'أول ب',grades:{name:'الصف الأول'}},{id:'a',name:'أول أ',grades:{name:'الصف الأول'}}]);expect(result[0]?.student?.id).toBe('1');});
 it('لا يخمن الطالب عند تكرار الاسم في الفصل',()=>{const s={full_name:'احمد محمد',class_id:'b',status:'active'};expect(matchMadrasati(rows,[{...s,id:'1'},{...s,id:'2'}],[{id:'b',name:'أول ب',grades:{name:'الصف الأول'}}])[0]?.issue).toBe('أكثر من طالب مطابق');});
 it('يتجاهل تكرار الطالب داخل الملف',()=>{const result=matchMadrasati([...rows,...rows],[{id:'1',full_name:'احمد محمد',class_id:'b',status:'active'}],[{id:'b',name:'أول ب',grades:{name:'الصف الأول'}}]);expect(result[1]?.issue).toBe('مكرر داخل الملف');});
 it('يقرأ الحصص الرقمية دون الخلط مع رقم أكبر',()=>{expect(parsePeriods('١، ٣، ٧، 12')).toEqual([1,3,7]);});
 it('يرفض الملفات التي لا تحتوي اسم الطالب والفصل',()=>{expect(()=>parseMadrasatiTable([['اسم','صف']])).toThrow();});
});
