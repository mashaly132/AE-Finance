# حصر وشوب دروينج

قسم المكتب الداخلي: يقرأ صور البلان والرندر وPDF (يحوّل الصفحات إلى صور محلياً)، يرسل صفحة واحدة في كل طلب بعد إجراء المستخدم، أو يحلل دفعة الملفات غير المحللة بالتتابع. لا يوجد حد عددي للملفات أو الصفحات؛ الحد لكل ملف 40 ميجابايت، والاستهلاك مقيد بذاكرة الجهاز وحصة الخدمة. عند تعذر المحرك الأساسي ينتقل إلى المحرك الاحتياطي؛ وإذا تعذرا تتوقف الدفعة مع الاحتفاظ بالنتائج الناجحة. يدعم المراجعة اليدوية قبل حساب المساحات. لا يستخرج هندسة DWG من صور منظور. DXF هندسة فراغات مستطيلة مراجعة بالمليمتر فقط. لا يمثل مسقطاً تنفيذياً متكاملاً. PDF A3 يتضمن البلان المرجعي والرسومات الأولية. الحصر والمقايسة يظلان مسودة حتى قياس البنود وتسعيرها ومراجعتها.
 
## تفعيل محركات التحليل
- Gemini هو المحرك الأساسي: أضف متغير Production سرياً باسم GEMINI_API_KEY من Google AI Studio. يستخدم `gemini-3.6-flash` للبلانات و`gemini-3.5-flash-lite` للرندرات، وكلاهما متاح في الخطة المجانية حسب وثائق Google. اترك مشروع Google على Free، لأن API لا يضمن عدم احتساب تكلفة بمجرد تفعيل فوترة الحساب.
- عند تعذر أحد نموذجي Gemini مؤقتاً (503 أو استجابة غير صالحة)، يُجرب النموذج الآخر لنفس الملف، بدون تبديل النماذج عند بلوغ حد الاستخدام. Cloudflare هو المحرك الاحتياطي عند بلوغ الحد أو عدم توفر Gemini. قيود الخدمة مستقلة عن عدد الملفات في البرنامج. تُرسل الصور إلى مقدم الخدمة المختار عند التحليل؛ قد تستخدم Google محتوى الخطة المجانية لتحسين خدماتها. لا ترفع ملفات سرية أو غير مصرح بمشاركتها.
- في حال بلوغ حصة محرك، يتم تجنب تكرار الطلبات إليه خلال الدفعة إلى أن تنتهي مهلة الانتظار لكل نوع ملف، مع إظهار اسم المحرك المستخدم وحفظ النتائج الناجحة على الجهاز.
- في حساب Cloudflare Free، أنشئ API Token محدوداً للحساب بصلاحية Workers AI (Run).
- في إعدادات Vercel للمشروع أضف متغيرات Production: CLOUDFLARE_ACCOUNT_ID و CLOUDFLARE_AI_TOKEN (Sensitive)، ثم أعد النشر. لا تضع الرمز في متغير VITE_ أو الكود.
- نموذج البلان @cf/qwen/qwen3.8-27b ونموذج الرندر الأقل استهلاكاً @cf/google/gemma-4-26b-a4b-it. الحصة اليومية مجانية ومحدودة، وتتجدد منتصف الليل UTC؛ لا ترقّ حساب Cloudflare لخطة مدفوعة ما لم تقصد ذلك.
- المصادقة تستخدم Supabase المستخدم والمكتب النشط. لا يخزن السيرفر الصور. المسودة النصية تحفظ على هذا الجهاز لكل مستخدم. تُحفظ الصور المضغوطة ونتائج التحليل على نفس الجهاز في IndexedDB لهذا المستخدم لاستكمال الملفات غير المحللة لاحقاً؛ يمكن إزالة الصور من القائمة وحفظ المسودة JSON. هذا الحفظ لا يسترجع ملفات رُفعت قبل إضافة الميزة.

- يمكن تحديد حالة الاستلام وشركة تشطيب الكهرباء والسلسلة واللون والخصم المرجعي. تسعير بنود الكهرباء يدوي حسب كتالوج الصنف؛ لا توجد تغذية أسعار تلقائية أو اعتماد تلقائي لأماكن العلب.

- يميز السيرفر Cloudflare 3036 و4006 (رفض مرتبط بالحصة) عن 3040 (ازدحام مؤقت) ويميز قيود Gemini، ويسجل رقم الخطأ دون محتوى الملفات أو بيانات الاعتماد. البلانات لها أولوية عند تحليل الدفعة.

- عند خطأ 503 مؤقت وتعذر الاحتياطي أيضاً، تعاد محاولة الملف مرة واحدة بعد انتظار 20–60 ثانية قابل للإلغاء؛ لا تتكرر المحاولة عند نفاد الحصة أو أخطاء الصلاحية. يطلب Gemma نتيجة JSON مختصرة مع إيقاف التفكير للرندرات، ويتحقق من محتوى الرد النهائي ولا يعتبر الرد المبتور أو الفارغ تحليلاً ناجحاً.

## حزمة الحصر واللوحات
- زر توليد حصر ولوحات المشروع يعيد استخدام النتائج المحفوظة، يجمع الفراغات ويرصد التكرار والتعارض، ويضيف نطاق أعمال مشروع وغرف وملاحظات مرصودة. لا يرسل طلب AI إضافياً. البنود المحتملة ليست بالضرورة منطبقة؛ استبعد المكرر وغير المنطبق. سعر الوحدة والكمية والمرجع والمعادلة قابلة للتعديل، ومراجعة البند تسقط عند تغيير بيانات القياس.
- إخراج PDF A4 للحصر المفصل حسب التخصص وPDF A3 بفهرس وبلوك بيانات والبلان المرجعي لكل تخصص وجداول تشطيبات وملاحظات وتفاصيل أبعاد مراجعة. أضف رموز التخصص على البلان ومعايرته بين نقطتين لملف DXF مستقل بالمليمتر. لا يرسم المسارات أو الفتحات أو الجدران المتجهة تلقائياً من صورة؛ يجب مراجعة المواقع والمواصفات والأسعار.
- زر اختياري لاقتراح مواضع رموز التنسيق على البلان المحدد فقط عبر Gemini/Cloudflare. النتائج إحداثيات نسبية تقريبية، لا تتضمن أحمالاً أو مسارات أو أبعاد تنفيذية، ولا تتحول تلقائياً إلى كميات معتمدة. يمكن تعديل الكروكي يدوياً.

## تحليل تكلفة الخامات والمصنعيات
- تحليل مستقل للتقدير المالي حسب الفراغ، يضم خانات المواد والمصنعيات، معاملات وهالك قابلة للتعديل، مصادر مؤرخة، ومجموعاً جزئياً للبنود المسعرة فقط. الأسعار المرجعية منشورات مصرية 2026 وليست عروض مقاول أو أسعار حية. القيم التي لا يوجد لها سعر مرجعي لا تُفترض. معاملات الاستهلاك والأطوال الافتراضية موازنات قابلة للتعديل وليست مواصفات تركيب، وتظل المقاسات والدوائر والأقطار والمقاطع حسب المختص.
- Excel يتضمن معادلات ضرب الكمية في السعر وملخصات تجمع من ورقة التفاصيل، وتجميع الخامات ومراجع الأسعار. PDF يُقسم تحليل كل فراغ وصفحات تجميع المواد وافتراضات التسعير.
- رسم خطوط المسارات على البلان مع معايرة طول أفقي وإدراجها في DXF، وتفاصيل موديولات الأرضيات والتجاليد والأسقف من الأبعاد المدخلة. لا تُفترض فتحات أو تنسيق الأحمال أو ميول الصرف من الصور.

### Room-level electrical and plumbing layouts
- Use the selected existing plan in **شوب دروينج الكهرباء والسباكة لكل فراغ**. Generate electrical and plumbing separately; the existing source analysis is kept and only a bounded room/finish summary is sent with the plan. Each discipline stores its own zones and points.
- Review individual room crops. Point tags are numbered and linked to a short use/evidence schedule. Move, add or delete points from the preview; manually drawn points/routes remain editable in the general drawing editor. Re-generating one discipline replaces its AI suggestions for that page only.
- Export either discipline as a branded landscape A3 PDF with a room register, room-level plans/schedules and missing-data list, or include them in the full drawing package. Existing calibrated DXF overlay export includes the proposed points and manually drawn routes.
- Electrical locations are suggestions based on entrances and visible room use. Plumbing identifies fixture supply/waste connections on the plan; unknown concealed routes, shafts, dimensions, load calculations and installation specifications require engineering coordination. The sheets are review drafts, not construction approval.

### Unified finishing workflow
1. Upload the dimensioned PDF/plan and 3D references; source list and preview scroll independently. Existing IndexedDB uploads/results are preserved.
2. Select floor material/brand for dry and wet rooms, wet wall ceramic/porcelain, water and drain systems and suppliers, electrical foundation and finish suppliers, and other finish brands. Per-room choices override defaults. Wet wall plaster is excluded unless wall porcelain is selected; ceiling plaster is independent. Selected specification prices use distinct editable keys; generic reference prices are identified as such, not presented as manufacturer's quotes.
3. Run the project in one action; cached source results and versioned layouts are reused. New render analysis extracts finishes and visual elevation data together. Electrical and plan-based plumbing layouts run automatically; cached renders with wall treatment observations are supplemented when needed. A provider interruption leaves completed results available for resumption.
4. The primary shop PDF is now a clean vector interpretation: room electrical plan traces only wall outlines/openings and dimension labels actually read (or a dashed rectangular schematic from recorded dimensions), not the furnished raster. Plumbing exports front wall elevations; unknown installation heights or wall attribution remain explicitly unplaced. Cladding/panel elevations show visual proportions and provisional dimensions when linked to room dimensions. Use the review editor to correct wall width/height, plumbing offsets/heights and duplicate camera angles. DXF exports dimensioned geometry and reviewed decor only; unplaced points are not invented. Exact installation routing/levels and engineering design require review.
5. PDF/Excel contain room-level detail and separate consolidated materials and labor; supplier rates, recipe assumptions and quantity edits remain editable. Repeated views of the same identified wall are alternative references rather than additive quantities; unknown wall dimensions remain incomplete.
