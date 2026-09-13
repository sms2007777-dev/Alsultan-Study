# Roadmap

- [x] Enable Lovable Cloud authentication and secure defaults
- [x] Create relational schema, RBAC, storage, indexes, and seed grades
- [x] Create initial administrator account
- [x] Restrict staff password generation and assignment to the main administrator with direct login
- [x] Build Arabic RTL application shell and dashboard
- [x] Build attendance and lateness module
- [x] Build case referrals and timeline
- [x] إزالة رسائل الجوال (Taqnyat) نهائيًا واعتماد رمز الدخول عبر البريد
- [x] Complete guardian message composer and delivery history
- [x] Build reports, print, Arabic PDF/Excel export, and Excel import preview
- [x] Build settings and audit log views
- [x] Rename platform to منصة السلطان الذكية
- [x] Larger default font plus font family/size controls in settings
- [x] Students module: manual entry, Excel import, blank template
- [x] Teachers module: manual entry, Excel import, blank template, accounts
- [x] Classes module with grades and manual entry
- [x] Teacher class assignments
- [x] Separate positive behaviors and violations with full editing
- [x] Teacher workspace: attendance, morning/class lateness, behavior, violations
- [x] Discipline, positive behavior, and violation leaderboards

## Remaining work
- Add real student, class, guardian, and staff records through the platform.
## الطلب الجديد
- [x] توليد وتعيين كلمات مرور الموظفين والمعلمين حصريًا من المدير الرئيسي مع دخول مباشر
- [x] تخصيص ألوان المنصة للمدير الرئيسي
- [x] دعم مراحل الابتدائي والمتوسط والثانوي وفصولها
- [x] دليل مخالفات المرحلة الابتدائية ومخالفات الهيئة بدرجاته الرسمية حتى الخامسة
- [x] إحالات المعلمين والإداريين لوكيل شؤون الطلاب والموجه الطلابي
- [x] إدارة الوكلاء والموجهين الطلابيين وصلاحياتهم
- [x] تقارير مستقلة ومفصلة PDF وExcel وطباعة
- [x] فتح بطاقات النظرة العامة وإضافة إحصائيات الطلاب والمعلمين
- [x] إظهار الإحصائيات المناسبة في حسابات المعلمين
- [x] تقييد تسجيل المعلم بطلاب الفصول المسندة إليه في قاعدة البيانات

- [x] شاشة تفاصيل الطالب: الغياب والتأخر والمخالفات والسلوك الإيجابي مع تقارير فصلية مفصلة
- [x] إشعار تلقائي للمعلم عند إرسال الإحالة لوكيل شؤون الطلاب مع تأكيد الاستلام من الوكيل
- [x] شاشة إعدادات قواعد السلوك لكل مرحلة والدرجات مع تعديل وتعطيل البنود للمدير الرئيسي

## طلبات جديدة (11 سبتمبر)
- [x] اختبار إنشاء حساب معلم جديد وظهوره في فصله وتسجيله للغياب/المخالفات/السلوك الإيجابي
- [x] شاشة متابعة الإحالة للمعلم (مُرسلة/مُستلمة/مُعالجة مع تاريخ كل خطوة)
- [x] نظام إحالات متدرج: المعلم ← وكيل شؤون الطلاب ← الموجه الطلابي ← اعتماد الإغلاق
- [x] مرفقات آمنة، خط زمني غير قابل للتعديل، تنبيهات فورية، وإجراءات إرشادية وتواصل ولي الأمر
- [x] لوحة مؤشرات للإحالات وتقارير PDF/Excel وسجل إحالات وإجراءات داخل ملف الطالب
- [ ] استكمال شاشة إعدادات قواعد السلوك (عرض حسب المرحلة، تعديل النقاط، ربطها بالسجلات)
- [ ] قالب بريد عربي مخصص لرمز الدخول (يتطلب إعداد نطاق البريد للمدرسة)
- [ ] شاشة إشعارات أولياء الأمور مع وقت الإرسال

## منظومة الشارات والنقاط والتقارير الرسمية
- [x] جداول الشارات والنقاط والتقارير المحفوظة مع الصلاحيات والقواعد التلقائية
- [x] قسم الشارات: منح المعلم، إدارة المدير، الإلغاء مع السبب والخصم
- [x] لوحة المتصدرين وإحصائيات المدير
- [x] قسم الإنجازات والشارات في ملف الطالب
- [x] تقارير PDF رسمية عربية بترويسة المدرسة
- [ ] التحقق: دخول المدير، رسائل تقنية OTP، تصدير التقارير، صلاحيات المعلمين

- [ ] اختبار إرسال رسالة تقنيات حقيقية إلى 966590095626
- [x] رفع شعار المدرسة من الإعدادات وعرضه على شاشة الدخول وداخل المنصة
- [x] إضافة شعار وزارة التعليم الافتراضي في منتصف كليشة التقارير وملفات PDF
- [x] تحديث لحظي للإدخالات في النظرة العامة عبر realtime لكل الجداول
- [x] اعتماد الحضور تلقائيًا: الحاضرون = إجمالي الطلاب − المسجلين غيابًا اليوم، مع بطاقة غياب اليوم
- [x] رصد سريع للغياب والتأخر لعدة طلاب دفعة واحدة
- [x] إسناد سريع لفصول المعلمين بالتأشير والاعتماد مرة واحدة
- [x] إسناد المواد للمعلمين مع الإضافة اليدوية
- [x] ربط مواد المعلم بفصوله وعرضها في صفحة الفصل وتقارير المعلمين
- [x] تقرير المعلمين وفصولهم: عدد الطلاب والغياب والتأخر والسلوك والمخالفات
- [ ] ربط GitHub والنشر على Cloudflare Workers (يتطلب خطوات من المستخدم في المحرر و Cloudflare)
- [x] إعادة تنسيق صفحة المعلم وإبقاء السلوك الإيجابي والمخالفة والإحالة فقط تحت اسم الطالب
