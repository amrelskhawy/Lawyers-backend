/**
 * The fixed practice-area categories every service is optionally filed
 * under. Fixed by business decision — there is no admin UI to add, rename or
 * delete one, only to assign/reassign a service to one of these.
 *
 * Kept here rather than as database rows so the Prisma `ServiceCategory` enum
 * (validity) and this array (display copy, icon, color, order) are each a
 * single source of truth, with no admin CRUD surface to keep in sync.
 */

export const SERVICE_CATEGORY_IDS = [
    "COMMERCIAL_AFFAIRS",
    "CRIMINAL_CYBERCRIME",
    "LABOR_DISPUTES",
    "FAMILY_PERSONAL_STATUS",
    "REAL_ESTATE",
    "BANKING_INSURANCE",
    "MEDICAL_MALPRACTICE",
    "ZAKAT_TAX",
    "EXECUTION_CASES",
] as const;

export type ServiceCategoryId = (typeof SERVICE_CATEGORY_IDS)[number];

export interface ServiceCategoryMeta {
    id: ServiceCategoryId;
    /** URL key for /services/category/:slug — stable, never renamed. */
    slug: string;
    /** Display order on the homepage grid and the admin select. */
    order: number;
    name_ar: string;
    name_en: string;
    /** Short teaser for the homepage card. */
    description_ar: string;
    description_en: string;
    /** Longer opening paragraph for the category's own page. */
    intro_ar: string;
    intro_en: string;
    /** Font Awesome class, e.g. "fa-briefcase". */
    icon: string;
    /** Hex accent used for the card band, icon badge and page hero. */
    color: string;
}

export const SERVICE_CATEGORIES: ServiceCategoryMeta[] = [
    {
        id: "COMMERCIAL_AFFAIRS",
        slug: "commercial-affairs",
        order: 1,
        name_ar: "القضايا والخدمات التجارية",
        name_en: "Commercial Affairs & Services",
        description_ar: "صياغة العقود التجارية وتأسيس الشركات وحل المنازعات التجارية بخبرة قانونية متخصصة.",
        description_en: "Contract drafting, company formation, and commercial dispute resolution.",
        intro_ar:
            "نقدم في شركة سعد البقمي للمحاماة خدمات قانونية متكاملة في القضايا والمنازعات التجارية، تشمل تقديم الاستشارات، وصياغة العقود ومراجعتها، ومنازعات العقود التجارية بمختلف أنواعها، ودعم تأسيس الشركات وإعادة هيكلتها، ومعالجة الخلافات بين الشركاء، وتمثيل العملاء أمام المحاكم التجارية والجهات القضائية واللجان ذات الاختصاص. كما نولي أهمية خاصة للحلول العملية عبر التسويات والصلح والوساطة متى كانت محققة لمصلحة العميل، بما يسهم في تقليل المخاطر والتكاليف وتسريع الوصول إلى نتائج فعالة. ونجمع بين التأصيل النظامي والخبرة العملية ببيئة الأعمال في المملكة لضمان حماية المصالح التجارية لعملائنا بأعلى درجات الدقة والاحتراف.",
        intro_en:
            "A full range of commercial legal services: company formation, drafting and reviewing commercial contracts, negotiation, and resolving commercial disputes before commercial courts and arbitration bodies.",
        icon: "fa-briefcase",
        color: "#c6a15b",
    },
    {
        id: "CRIMINAL_CYBERCRIME",
        slug: "criminal-cybercrime",
        order: 2,
        name_ar: "القضايا الجنائية والجرائم المعلوماتية",
        name_en: "Criminal Cases & Cybercrime",
        description_ar: "دفاع جنائي متمرس ومتابعة قضايا الجرائم المعلوماتية أمام النيابة العامة والمحاكم الجزائية.",
        description_en: "Criminal defense and cybercrime case handling before public prosecution and courts.",
        intro_ar:
            "نقدم في شركة سعد البقمي للمحاماة خدمات الدفاع والتمثيل الجنائي بكفاءة عالية في مختلف مراحل الدعوى، بدءًا من مرحلة الاستدلال والتحقيق، مرورًا بإجراءات المحاكمة، وانتهاءً بمرحلة الاعتراض على الأحكام وتنفيذها وفق الأنظمة. كما نمتلك خبرة متخصصة في قضايا الجرائم المعلوماتية، بما يشمل الاحتيال الإلكتروني، والابتزاز الرقمي، وانتهاك الخصوصية، وجرائم إساءة استخدام الحسابات والبيانات. ونتولى إعداد البلاغات وصياغة الشكاوى ومتابعتها لدى الجهات المختصة، إلى جانب فحص الأدلة الرقمية وتقييم حجيتها وبناء الدفوع المرتبطة بها، بما يعزز الموقف القانوني للعميل. ونعمل على حماية حقوق عملائنا سواء كانوا متهمين أو مجنيًا عليهم، بما في ذلك المطالبة بالتعويض عن الأضرار الناتجة عن التشهير أو الابتزاز أو الاختراق، مع مراعاة حساسية هذا النوع من القضايا وسرعة تطور الأنظمة والوسائل التقنية، لضمان تمثيل قانوني دقيق وإجراءات فعالة.",
        intro_en:
            "We handle criminal defense across all case types and pursue cybercrime and online fraud cases before public prosecution and criminal courts, protecting our clients' rights at every stage.",
        icon: "fa-shield-halved",
        color: "#8e2f3c",
    },
    {
        id: "LABOR_DISPUTES",
        slug: "labor-disputes",
        order: 3,
        name_ar: "منازعات العمل والعمال",
        name_en: "Labor & Employment Disputes",
        description_ar: "تمثيل أصحاب العمل والعمال في منازعات العمل أمام المحاكم العمالية وتسوية المستحقات.",
        description_en: "Representing employers and employees in labor disputes and settlements.",
        intro_ar:
            "نقدم في شركة سعد البقمي للمحاماة خدمات قانونية متكاملة في القضايا والمنازعات العمالية، تشمل تمثيل أصحاب العمل والعاملين على حد سواء في مختلف مراحل النزاع. ونتولى معالجة القضايا المتعلقة بالفصل وإنهاء العلاقة التعاقدية، والمستحقات المالية، وإنهاء العقود وما يترتب عليه من مطالبات، مع تقديم الاستشارات اللازمة لتقييم الموقف النظامي وتحديد المسار الأنسب. كما نساعد أصحاب العمل في الجوانب الوقائية والتنظيمية، بما في ذلك إعداد ومراجعة عقود العمل، واللوائح الداخلية ولوائح تنظيم العمل، وتطبيق الجزاءات والإجراءات التأديبية وفق المتطلبات النظامية بما يقلل مخاطر النزاعات. ونتولى أيضًا قضايا إصابات العمل وما يرتبط بها من حقوق وتعويضات وإجراءات. ونتولى تمثيل العملاء أمام مكاتب العمل والجهات المختصة والمحاكم العمالية، مع التركيز على حلول عملية وفعالة، بما في ذلك التسويات الودية متى كانت مجدية، بما يوازن بين حفظ الحقوق وتقليل آثار النزاع والمحافظة على استقرار العلاقة التعاقدية قدر الإمكان.",
        intro_en:
            "Legal advice and representation in labor and employment disputes — termination, settlement of dues, employment contracts, and HR policy — before the competent labor courts.",
        icon: "fa-people-carry-box",
        color: "#35618f",
    },
    {
        id: "FAMILY_PERSONAL_STATUS",
        slug: "family-personal-status",
        order: 4,
        name_ar: "قضايا الأسرة والأحوال الشخصية",
        name_en: "Family & Personal Status",
        description_ar: "استشارات ومرافعات في قضايا الطلاق والحضانة والميراث والأحوال الشخصية.",
        description_en: "Advice and litigation in divorce, custody, inheritance, and personal status matters.",
        intro_ar:
            "نقدم في شركة سعد البقمي للمحاماة خدمات قانونية متخصصة في قضايا الأسرة والأحوال الشخصية، مع إدراك كامل لحساسية هذا النوع من النزاعات وما يرتبط به من اعتبارات اجتماعية وإنسانية. ونحرص على تقديم دعم قانوني يجمع بين الاحترافية والحزم في حفظ الحقوق وبين الخصوصية والسرية وتقدير ظروف الأسرة، مع العمل قدر الإمكان على الوصول إلى حلول تقلل آثار النزاع وتحفظ الاستقرار الأسري. وتشمل خدماتنا نطاقًا واسعًا من القضايا، من أبرزها الطلاق والخلع والفسخ وما يتصل بها من آثار نظامية، والحضانة والزيارة وتنظيم التواصل بما يراعي مصلحة المحضون ويضمن وضوح الالتزامات، والنفقة سواء نفقة الزوجة أو الأبناء والمطالبة بها أو الاعتراض على تقديرها بحسب معطيات كل حالة، وإثبات النسب وما يرتبط به من إجراءات وطلبات، وإثبات الزواج أو الطلاق وتوثيق الوقائع ذات الصلة عند الحاجة وفق الإجراءات النظامية، والاتفاقيات الأسرية والتسويات الودية وصياغة محاضر الصلح بصورة تحفظ الحقوق وتقلل فرص تجدد النزاع، والتركات والمواريث وقسمة التركات مع تقديم الاستشارات الشرعية والنظامية وحصر الورثة وإدارة إجراءات القسمة الودية أو القضائية ومعالجة الاعتراضات، والوصايا وما يتعلق بإثباتها أو الاعتراض عليها وصياغتها بصورة واضحة ومضبوطة لتجنب النزاعات مستقبلًا. كما نتولى تمثيل العملاء ومتابعة الإجراءات أمام محاكم الأحوال الشخصية والجهات ذات الاختصاص، مع إعداد اللوائح والمذكرات، وتجهيز المستندات والمتطلبات، وشرح الخيارات النظامية للعميل بصورة واضحة تساعده على اتخاذ القرار المناسب، وصولًا إلى أفضل نتيجة ممكنة وفق الأنظمة وبأقصر وقت متاح.",
        intro_en:
            "We handle personal status matters — marriage, divorce, custody, alimony, and estate division — with discretion, offering balanced legal solutions that respect the human side of every case.",
        icon: "fa-people-roof",
        color: "#2f6f5e",
    },
    {
        id: "REAL_ESTATE",
        slug: "real-estate",
        order: 5,
        name_ar: "المنازعات والخدمات العقارية",
        name_en: "Real Estate Disputes & Services",
        description_ar: "صياغة عقود البيع والإيجار وحل المنازعات العقارية وتوثيق الملكية.",
        description_en: "Sale and lease contracts, and resolving real estate disputes.",
        intro_ar:
            "نقدم في شركة سعد البقمي للمحاماة استشارات وخدمات قانونية متكاملة في المجال العقاري، تشمل صياغة ومراجعة عقود البيع والشراء والإيجار وغيرها من التصرفات العقارية، ودراسة البنود الجوهرية والالتزامات والضمانات بما يحد من المخاطر ويعزز سلامة التعاملات قبل إتمامها. كما نتولى معالجة النزاعات العقارية بمختلف أنواعها، بما في ذلك النزاعات المتعلقة بالملكية والانتفاع والحدود والحقوق العينية، وما يتصل بإجراءات التسجيل والإفراغ وإثبات الملكية، مع تمثيل العملاء أمام المحاكم والجهات القضائية واللجان ذات الاختصاص. وتشمل خدماتنا العقارية كذلك، بحسب طبيعة كل حالة، منازعات الإيجارات مثل مطالبات الأجرة والإخلاء وفسخ عقود الإيجار والتعويضات عن الأضرار ومعالجة النزاعات الناشئة عن الإخلال بالالتزامات التعاقدية، والفرز وتقسيم العقارات والشراكات العقارية بما في ذلك تنظيم العلاقة بين الشركاء ومعالجة الخلافات حول الحصص والانتفاع وتقديم الدعم النظامي في إجراءات الفرز والقسمة الودية أو القضائية بما يحفظ الحقوق ويقلل فرص تصاعد النزاع، والنزاعات الناشئة عن المقاولات والتطوير العقاري كالنزاعات المتعلقة بعقود المقاولات والتأخر في التنفيذ والعيوب والمطالبات المالية والتعويضات مع تقييم الموقف التعاقدي والأنظمة ذات العلاقة وتحديد المسار الإجرائي الأنسب، والتسويات والصلح والوساطة حيث نولي اهتمامًا خاصًا بالحلول الودية متى كانت محققة لمصلحة العميل عبر إدارة المفاوضات وصياغة اتفاقيات التسوية ومحاضر الصلح بصورة واضحة ومحكمة تقلل احتمالات تجدد النزاع وتسرع الوصول إلى نتيجة عملية. ونعمل مع الأفراد والمستثمرين على حماية استثماراتهم العقارية عبر نهج يجمع بين الدقة النظامية والفهم العملي للسوق، مع التركيز على الوقاية من النزاعات بقدر الإمكان والتمثيل القضائي الفعال عند الحاجة، بما يحقق أعلى قدر من الأمان القانوني والثقة في المعاملات العقارية.",
        intro_en:
            "Comprehensive real estate legal services covering sale, lease and development contracts, and resolving ownership, handover, and hidden-defect disputes before the competent authorities.",
        icon: "fa-building",
        color: "#a15c2f",
    },
    {
        id: "BANKING_INSURANCE",
        slug: "banking-insurance",
        order: 6,
        name_ar: "المنازعات المصرفية والتأمين",
        name_en: "Banking & Insurance Disputes",
        description_ar: "تمثيل قانوني في المنازعات المصرفية ومطالبات التأمين أمام الجهات المختصة.",
        description_en: "Legal representation in banking disputes and insurance claims.",
        intro_ar:
            "نقدم في شركة سعد البقمي للمحاماة خدمات قانونية متخصصة في المنازعات المصرفية ومنازعات التأمين، مع خبرة في التعامل مع الملفات ذات الطبيعة التعاقدية والمالية المعقدة. وتشمل خدماتنا نزاعات القروض والتمويل وما يرتبط بها من التزامات وضمانات، ومتابعة مطالبات التأمين والاعتراض على قرارات الرفض أو تخفيض التعويض، إضافة إلى قضايا التعثر المالي وما يترتب عليه من مطالبات وإجراءات. كما نتولى، بحسب طبيعة كل حالة، معالجة نطاق أوسع من المنازعات المرتبطة بالأعمال المصرفية والتأمينية، ومنها منازعات الضمانات والتحصيل مثل الرهن والكفالات والسندات لأمر والكمبيالات وأدوات الإثبات ذات الصلة وما ينشأ عنها من مطالبات وإجراءات تحصيل، ونزاعات بطاقات الائتمان والعمليات المصرفية بما في ذلك الاعتراض على الخصم غير المصرح به أو النزاعات المتعلقة بالمدفوعات والعمليات البنكية وفق ما تسمح به الأنظمة واللوائح والتعليمات ذات العلاقة، ومطالبات التعويض عن الضرر الناتج عن الإخلال بالالتزامات التعاقدية أو الخطأ أو التقصير في تنفيذ ما تم الاتفاق عليه مع تقدير الأضرار وصياغة المطالبات بصورة نظامية، والتفاوض وإدارة التسويات حيث نولي اهتمامًا خاصًا للحلول العملية بما في ذلك التسويات الودية وصياغة اتفاقيات التسوية وإعادة الجدولة أو إعادة هيكلة المديونية متى كانت محققة لمصلحة العميل وتقلل من المخاطر والتكاليف. ونتولى تمثيل عملائنا سواء كانوا أفرادًا أو منشآت أمام اللجان والجهات ذات الاختصاص والجهات القضائية والرقابية ذات الصلة، مع التركيز على حماية الحقوق المالية والتعاقدية وتقييم المخاطر وبناء استراتيجية قانونية واضحة تحقق أفضل نتيجة ممكنة.",
        intro_en:
            "We represent clients in banking disputes such as credit facilities and mortgages, and in rejected or delayed insurance claims, before banking dispute committees and insurance settlement bodies.",
        icon: "fa-building-columns",
        color: "#3a3f8b",
    },
    {
        id: "MEDICAL_MALPRACTICE",
        slug: "medical-malpractice",
        order: 7,
        name_ar: "الأخطاء والمسؤولية الطبية",
        name_en: "Medical Errors & Liability",
        description_ar: "متابعة قضايا الأخطاء الطبية وتحديد المسؤولية والمطالبة بالتعويض العادل.",
        description_en: "Pursuing medical malpractice claims and fair compensation.",
        intro_ar:
            "نقدم في شركة سعد البقمي للمحاماة خدمات قانونية متخصصة في قضايا الأخطاء والمسؤولية الطبية وما يتصل بمسؤولية مقدمي الرعاية الصحية، مع فهم دقيق لطبيعة هذا النوع من القضايا التي تتداخل فيها الجوانب النظامية والفنية. وتشمل خدماتنا دراسة الوقائع والملف الطبي، وتحديد أوجه المسؤولية، وإثبات الخطأ الطبي وبناء المطالبة على أسس نظامية سليمة، إلى جانب تقدير التعويضات والمطالبة بها وفق ما تقرره الأنظمة والجهات المختصة. كما نتولى تمثيل العملاء والترافع أمام اللجان الطبية والجهات القضائية واللجان ذات الاختصاص، مع إدارة الملف بشكل مهني يوازن بين دقة الإجراءات وسرعة التعامل مع المتطلبات الفنية. وتشمل خدماتنا كذلك مراجعة التقارير الطبية الشرعية والفنية وتحليلها وتقديم الملاحظات اللازمة عليها ورفع الاعتراضات النظامية عند وجود قصور أو تعارض في النتائج أو المنهجية، والمطالبة بالتعويض عن الأضرار وربطها بالأدلة والتقارير بما يشمل الأضرار الجسدية والمادية والمعنوية بحسب ما تسمح به الأنظمة وما تستقر عليه الجهات المختصة، ومعالجة القضايا المرتبطة بالموافقة المستنيرة وسرية المعلومات الطبية والإهمال في المتابعة أو التشخيص أو العلاج أو تأخر الإجراء الطبي وفق تفاصيل كل واقعة وحدود المسؤولية النظامية، والتفاوض والتسويات الودية قبل التقاضي وبعده متى كانت محققة لمصلحة العميل مع صياغة اتفاقيات تسوية واضحة ومحكمة تحفظ الحقوق وتقلل احتمالات تجدد النزاع. وندافع عن حقوق المرضى المتضررين بمهنية عالية، وفي المقابل نساند المنشآت الصحية والممارسين الصحيين في مواجهة الدعاوى غير المؤسسة، عبر إعداد الدفوع النظامية وتقديم الردود المهنية على ما يثار من مطالبات وتمثيلهم بما يحفظ حقوقهم ويضمن سلامة الإجراءات.",
        intro_en:
            "We support patients and their families in medical malpractice cases, establishing liability before the Saudi Commission for Health Specialties and medical committees, and pursuing fair compensation.",
        icon: "fa-briefcase-medical",
        color: "#1f7a72",
    },
    {
        id: "ZAKAT_TAX",
        slug: "zakat-tax",
        order: 8,
        name_ar: "القضايا والاعتراضات الزكاوية والضريبية",
        name_en: "Zakat & Tax Cases and Objections",
        description_ar: "إعداد الاعتراضات الزكوية والضريبية ومتابعتها أمام لجان الاعتراض الضريبي.",
        description_en: "Preparing and pursuing zakat and tax objections before dispute committees.",
        intro_ar:
            "نقدم في شركة سعد البقمي للمحاماة خدمات قانونية متخصصة في المنازعات الزكوية والضريبية، ونساند الأفراد والمنشآت في إدارة ملفاتهم بكفاءة منذ مرحلة المراجعة وحتى صدور القرار النهائي. وتشمل خدماتنا مراجعة الربوط والتقديرات وتحليل الأسس النظامية والفنية التي بنيت عليها، وتقديم الاعتراضات على ربوط الزكاة وضريبة القيمة المضافة وغيرها من الالتزامات ذات الصلة، إلى جانب إعداد المذكرات والدفوع اللازمة. كما نتولى، بحسب طبيعة كل حالة، مجموعة من الإجراءات الداعمة التي تعزز فرص نجاح الاعتراض وتقلل الآثار المالية، ومنها طلبات إعادة النظر أو التصحيح ومعالجة الملاحظات مبكرًا متى أمكن بما يساعد على تدارك الإشكالات قبل تصاعدها أو ترتب آثار إضافية، وتجهيز المستندات والفواتير والسجلات وترتيب ملف الاعتراض بصورة منهجية بما يدعم الموقف النظامي والفني للعميل ويربط الوقائع بالمستندات الداعمة بشكل واضح، والاعتراضات المتعلقة بالغرامات مثل غرامات التأخير أو المخالفات وطلب إلغائها أو تخفيضها وفق الضوابط والوقائع والدفوع الممكنة في كل حالة، والتفاوض وإدارة التسويات ومناقشة الحلول العملية متى كانت محققة لمصلحة العميل مع صياغة أي تسوية أو اتفاق بشكل واضح يضمن حفظ الحقوق وتقليل المخاطر. ونتولى تمثيل العملاء أمام لجان وجهات الفصل والاعتراض الزكوي والضريبي والجهات ذات الاختصاص، مع متابعة دقيقة تراعي الجوانب النظامية والمحاسبية، بهدف تقليل الأعباء غير المستحقة وتصحيح المعالجة عند وجود أخطاء وحماية حقوق العميل في مواجهة هيئة الزكاة والضريبة والجمارك.",
        intro_en:
            "We provide advice and prepare objections to zakat and tax assessments, representing clients before zakat and tax dispute resolution committees to secure the best possible outcome.",
        icon: "fa-file-invoice-dollar",
        color: "#6b3f7a",
    },
    {
        id: "EXECUTION_CASES",
        slug: "execution-cases",
        order: 9,
        name_ar: "قضايا التنفيذ",
        name_en: "Execution Cases",
        description_ar: "متابعة طلبات التنفيذ واستيفاء الحقوق أمام محاكم التنفيذ بكفاءة وسرعة.",
        description_en: "Pursuing execution requests and enforcing judgments before execution courts.",
        intro_ar:
            "نقدم في شركة سعد البقمي للمحاماة خدمات قانونية متخصصة في قضايا وإجراءات التنفيذ، ونساند الأفراد والمنشآت في تحصيل حقوقهم وتحويل السندات التنفيذية إلى نتائج عملية عبر متابعة إجراءات التنفيذ بدقة وكفاءة. وتشمل خدماتنا تقديم الاستشارات، وإعداد الطلبات والمذكرات، وتمثيل العملاء أمام محاكم ودوائر التنفيذ والجهات ذات الاختصاص، بما يضمن سلامة الإجراءات وتسريع تحصيل الحقوق قدر الإمكان. وتتضمن خدمات التنفيذ، بحسب طبيعة كل ملف، تقديم طلبات التنفيذ ومتابعة الإجراءات حتى تمام السداد أو إنهاء الملف، وتنفيذ السندات التنفيذية مثل الأحكام القضائية والسندات لأمر والكمبيالات والشيكات والعقود والسندات التي تكتسب صفة التنفيذ وفق الأنظمة، وتحصيل ديون الشركات والمنشآت ومتابعة المطالبات المالية التجارية بما في ذلك التنسيق مع الإدارات المالية وتقديم مسار واضح للتحصيل، وتحصيل حقوق الأفراد الناتجة عن معاملات مالية أو التزامات تعاقدية ومتابعة تنفيذها وفق الإجراءات النظامية، ومنازعات التنفيذ والاعتراضات وطلبات الإيقاف أو المعالجة الإجرائية بحسب الحالة مع إعداد الدفوع النظامية وتمثيل العميل أمام الجهة المختصة، والطلبات والإجراءات التحفظية مثل الحجز والإفصاح عن الأموال والمنع من السفر وغيرها من الإجراءات المقررة نظامًا بما يخدم مصلحة العميل، والتسويات وجدولة السداد وصياغة اتفاقيات الصلح المرتبطة بالتنفيذ بما يحفظ الحقوق ويضمن وضوح الالتزامات وآلية السداد.",
        intro_en:
            "We prepare and pursue execution requests before execution courts to enforce rights established by judgments and executive instruments, including attaching debtor assets, travel bans, and the legal measures needed to secure our clients' rights.",
        icon: "fa-gavel",
        color: "#4a4a4a",
    },
];

export const SERVICE_CATEGORY_BY_ID = new Map(SERVICE_CATEGORIES.map((c) => [c.id, c]));
export const SERVICE_CATEGORY_BY_SLUG = new Map(SERVICE_CATEGORIES.map((c) => [c.slug, c]));

/** Short URLs that were shared for a category. The page's canonical stays the real slug. */
const SLUG_ALIASES: Record<string, string> = {
    commercial: "commercial-affairs",
    criminal: "criminal-cybercrime",
    labor: "labor-disputes",
    family: "family-personal-status",
    banking: "banking-insurance",
    medical: "medical-malpractice",
    zakat: "zakat-tax",
    execution: "execution-cases",
};

export function findServiceCategory(slug: string): ServiceCategoryMeta | undefined {
    return SERVICE_CATEGORY_BY_SLUG.get(SLUG_ALIASES[slug] ?? slug);
}
