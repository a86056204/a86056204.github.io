/* Interface text in English and Arabic, plus number, size and date formatting. */

const STRINGS = {
  en: {
    'nav.home': 'Home', 'nav.library': 'Library', 'nav.downloads': 'Downloads', 'nav.settings': 'Settings',
    'nav.label': 'Main', 'skip': 'Skip to content', 'lang.switch': 'العربية', 'lang.switchLabel': 'Switch to Arabic',
    'brand.alt': 'UTR Games',

    'core.download': 'Download', 'core.pause': 'Pause', 'core.resume': 'Resume', 'core.retry': 'Try again',
    'core.play': 'Play', 'core.update': 'Update', 'core.repair': 'Repair', 'core.queued': 'Queued',
    'core.soon': 'Coming soon', 'core.playOnline': 'Play', 'core.online': 'online', 'core.offline': 'offline',

    'action.details': 'Details', 'action.favorite': 'Add to favorites', 'action.unfavorite': 'Remove from favorites',
    'action.share': 'Share', 'action.cancel': 'Cancel download', 'action.playCurrent': 'Play current version',
    'action.uninstall': 'Uninstall', 'action.verify': 'Check files', 'action.close': 'Close', 'action.retry': 'Try again',
    'action.play': 'Play', 'action.pause': 'Pause', 'action.resume': 'Resume', 'action.update': 'Update',
    'action.updateAll': 'Update all', 'action.check': 'Check for updates', 'action.keep': 'Keep it',
    'action.reload': 'Reload', 'action.later': 'Later', 'action.clearSearch': 'Clear search',

    'state.available': 'Not downloaded', 'state.installed': 'Ready', 'state.update': 'Update ready',
    'state.queued': 'Waiting', 'state.downloading': 'Downloading', 'state.paused': 'Paused', 'state.error': 'Failed',
    'state.broken': 'Needs repair', 'state.comingSoon': 'Coming soon', 'state.online': 'Online',

    'fact.genre': 'Genre', 'fact.size': 'Size', 'fact.version': 'Version', 'fact.played': 'Time played',
    'fact.lastPlayed': 'Last played', 'fact.installed': 'Downloaded on', 'fact.released': 'Released',
    'fact.files': 'Files', 'fact.score': 'Best score',

    'note.update': 'A new version is ready. It needs {size}.',
    'note.broken': 'Some files are missing. Repair downloads them again.',
    'note.online': 'This browser can’t keep games offline, so they play while you’re online.',
    'note.offlineUnavailable': 'Connect to the internet to download this game.',
    'note.removed': 'This game is no longer in the library. Your copy still works.',
    'note.previewInstall': 'Preview: downloads are simulated here.',

    'error.offline': 'You’re offline. The download continues when you reconnect.',
    'error.network': 'The download stopped. Check your connection and try again.',
    'error.missing': 'A game file is missing from the server.',
    'error.integrity': 'A downloaded file doesn’t match the published version. Try again in a few minutes.',
    'error.space': 'Not enough storage space. Free some space and try again.',
    'error.busy': 'This game is already downloading in another tab.',
    'error.unknown': 'The download didn’t finish. Try again.',

    'home.empty.title': 'No games yet', 'home.empty.text': 'New games will appear here. Check back soon.',
    'home.rail': 'Games',
    'load.title': 'Loading games', 'load.fail.title': 'Couldn’t load the games',
    'load.fail.text': 'Check your connection, then try again.',

    'library.title': 'Library', 'library.search': 'Search games', 'library.filter': 'Show',
    'filter.all': 'All', 'filter.installed': 'On this device', 'filter.updates': 'Updates', 'filter.favorites': 'Favorites',
    'library.none.search': 'No games match your search.',
    'library.none.installed': 'Nothing downloaded yet. Pick a game and download it.',
    'library.none.updates': 'Every game is up to date.',
    'library.none.favorites': 'No favorites yet. Use the heart on a game to keep it here.',

    'downloads.title': 'Downloads', 'downloads.active': 'In progress', 'downloads.updates': 'Updates',
    'downloads.device': 'On this device', 'downloads.idle': 'Nothing is downloading.',
    'downloads.empty': 'No games on this device yet.', 'downloads.browse': 'Browse the library',
    'downloads.storage': 'Storage', 'downloads.used': 'Your games use {games}. {free} is free for this app.',
    'downloads.usedOnly': 'Your games use {games}.', 'downloads.upToDate': 'Every game is up to date.',
    'downloads.found': 'Updates found: {count}', 'downloads.checkOffline': 'You’re offline, so updates can’t be checked.',
    'downloads.progress': '{done} of {total}',

    'settings.title': 'Settings', 'settings.language': 'Language', 'settings.language.hint': 'Changes the launcher and the games that support it.',
    'settings.effects': 'Visual effects', 'settings.effects.full': 'Full', 'settings.effects.calm': 'Calm',
    'settings.effects.hint': 'Calm turns off glows and animation.',
    'settings.auto': 'Update games automatically', 'settings.auto.hint': 'New versions download while UTR Games is open.',
    'settings.install': 'Install UTR Games', 'settings.install.button': 'Install app',
    'settings.install.hint': 'Opens in its own window and helps keep your downloads.',
    'settings.install.ios': 'In Safari, tap Share, then “Add to Home Screen”.',
    'settings.install.other': 'Use your browser’s menu and choose “Install app” or “Add to Home screen”.',
    'settings.install.done': 'UTR Games is installed.',
    'settings.protect': 'Protect downloads', 'settings.protect.button': 'Protect',
    'settings.protect.hint': 'Asks the browser not to clear your games when space runs low.',
    'settings.protect.on': 'Your downloads are protected.',
    'settings.protect.no': 'The browser didn’t allow it yet. Installing the app usually helps.',
    'settings.backup': 'Back up progress', 'settings.backup.hint': 'Saves, best scores and favorites in one file.',
    'settings.backup.export': 'Save backup', 'settings.backup.import': 'Restore backup',
    'settings.backup.saved': 'Backup saved.', 'settings.backup.restored': 'Backup restored.',
    'settings.backup.bad': 'That file isn’t a UTR Games backup.',
    'settings.reset': 'Erase everything', 'settings.reset.button': 'Erase',
    'settings.reset.hint': 'Removes downloaded games, saves and settings from this device.',
    'settings.about': 'About', 'settings.about.version': 'Launcher version {version}',
    'settings.privacy': 'Privacy policy', 'settings.terms': 'Terms of use', 'settings.contact': 'Contact',

    'confirm.uninstall.title': 'Uninstall {name}?',
    'confirm.uninstall.text': 'The game is removed from this device. You can download it again.',
    'confirm.uninstall.saves': 'Also delete saved progress and scores',
    'confirm.cancel.title': 'Cancel this download?', 'confirm.cancel.text': 'The files downloaded so far are removed.',
    'confirm.reset.title': 'Erase everything?', 'confirm.reset.text': 'All games, saves and settings on this device are deleted. This can’t be undone.',
    'confirm.restore.title': 'Restore this backup?', 'confirm.restore.text': 'Saved progress in the file replaces progress with the same name on this device.',

    'details.about': 'About', 'details.controls': 'How to play', 'details.new': 'What’s new',

    'toast.installed': '{name} is ready to play.', 'toast.updated': '{name} is up to date.',
    'toast.uninstalled': '{name} was uninstalled.', 'toast.verified': 'All files are fine.',
    'toast.repairing': 'Repairing {count} files.', 'toast.copied': 'Link copied.', 'toast.copyFail': 'Couldn’t copy the link.',
    'toast.needDownload': 'Download the game first.', 'toast.erasing': 'Erasing…',

    'banner.offline': 'You’re offline. Downloaded games still work.',
    'banner.update': 'A new version of UTR Games is ready.',
    'banner.preview': 'Preview. Downloads and ads are simulated.',

    'age.title': 'What year were you born?', 'age.text': 'This helps show content and ads that suit you. It stays on this device.',
    'age.choose': 'Choose a year', 'age.continue': 'Continue',
    'ad.sample': 'Sample ad', 'ad.sample.text': 'Real AdMob video ads appear only in the Android app.',
    'ad.wait': 'Reward in {n}', 'ad.claim': 'Claim reward', 'ad.skip': 'Close without reward',
    'settings.adPrivacy': 'Ad privacy choices', 'settings.adPrivacy.hint': 'Review or change what you agreed to for ads.',
    'settings.adPrivacy.button': 'Manage choices', 'settings.backup.notSaved': 'The backup wasn’t saved.',

    'player.back': 'Back', 'player.restart': 'Restart', 'player.fullscreen': 'Full screen',
    'player.exitFullscreen': 'Leave full screen', 'player.loading': 'Starting {name}',
    'player.missing': 'Some game files are missing.',
  },
  ar: {
    'nav.home': 'الرئيسية', 'nav.library': 'المكتبة', 'nav.downloads': 'التنزيلات', 'nav.settings': 'الإعدادات',
    'nav.label': 'التنقل', 'skip': 'انتقل إلى المحتوى', 'lang.switch': 'English', 'lang.switchLabel': 'التبديل إلى الإنجليزية',
    'brand.alt': 'UTR Games',

    'core.download': 'تنزيل', 'core.pause': 'إيقاف', 'core.resume': 'متابعة', 'core.retry': 'أعد المحاولة',
    'core.play': 'العب', 'core.update': 'تحديث', 'core.repair': 'إصلاح', 'core.queued': 'في الانتظار',
    'core.soon': 'قريبًا', 'core.playOnline': 'العب', 'core.online': 'عبر الإنترنت', 'core.offline': 'دون اتصال',

    'action.details': 'التفاصيل', 'action.favorite': 'أضف إلى المفضلة', 'action.unfavorite': 'أزل من المفضلة',
    'action.share': 'مشاركة', 'action.cancel': 'إلغاء التنزيل', 'action.playCurrent': 'العب الإصدار الحالي',
    'action.uninstall': 'إزالة', 'action.verify': 'فحص الملفات', 'action.close': 'إغلاق', 'action.retry': 'أعد المحاولة',
    'action.play': 'العب', 'action.pause': 'إيقاف مؤقت', 'action.resume': 'متابعة', 'action.update': 'تحديث',
    'action.updateAll': 'تحديث الكل', 'action.check': 'البحث عن تحديثات', 'action.keep': 'إبقاؤه',
    'action.reload': 'إعادة التحميل', 'action.later': 'لاحقًا', 'action.clearSearch': 'مسح البحث',

    'state.available': 'غير مُنزَّلة', 'state.installed': 'جاهزة', 'state.update': 'يتوفر تحديث',
    'state.queued': 'في الانتظار', 'state.downloading': 'جارٍ التنزيل', 'state.paused': 'متوقف مؤقتًا', 'state.error': 'تعذّر',
    'state.broken': 'تحتاج إلى إصلاح', 'state.comingSoon': 'قريبًا', 'state.online': 'عبر الإنترنت',

    'fact.genre': 'النوع', 'fact.size': 'الحجم', 'fact.version': 'الإصدار', 'fact.played': 'مدة اللعب',
    'fact.lastPlayed': 'آخر لعب', 'fact.installed': 'تاريخ التنزيل', 'fact.released': 'تاريخ الإصدار',
    'fact.files': 'الملفات', 'fact.score': 'أفضل نتيجة',

    'note.update': 'إصدار جديد جاهز، ويحتاج إلى {size}.',
    'note.broken': 'بعض الملفات مفقودة. الإصلاح ينزّلها من جديد.',
    'note.online': 'هذا المتصفح لا يستطيع حفظ الألعاب، لذا تعمل أثناء الاتصال بالإنترنت.',
    'note.offlineUnavailable': 'اتصل بالإنترنت لتنزيل هذه اللعبة.',
    'note.removed': 'لم تعد هذه اللعبة في المكتبة. نسختك ما زالت تعمل.',
    'note.previewInstall': 'معاينة: التنزيل هنا تجريبي.',

    'error.offline': 'أنت غير متصل. سيستمر التنزيل عند عودة الاتصال.',
    'error.network': 'توقف التنزيل. تحقق من الاتصال ثم أعد المحاولة.',
    'error.missing': 'أحد ملفات اللعبة غير موجود على الخادم.',
    'error.integrity': 'أحد الملفات لا يطابق النسخة المنشورة. أعد المحاولة بعد بضع دقائق.',
    'error.space': 'لا توجد مساحة كافية. أخلِ بعض المساحة ثم أعد المحاولة.',
    'error.busy': 'هذه اللعبة يجري تنزيلها في تبويب آخر.',
    'error.unknown': 'لم يكتمل التنزيل. أعد المحاولة.',

    'home.empty.title': 'لا توجد ألعاب بعد', 'home.empty.text': 'ستظهر الألعاب الجديدة هنا. عُد قريبًا.',
    'home.rail': 'الألعاب',
    'load.title': 'جارٍ تحميل الألعاب', 'load.fail.title': 'تعذّر تحميل الألعاب',
    'load.fail.text': 'تحقق من الاتصال ثم أعد المحاولة.',

    'library.title': 'المكتبة', 'library.search': 'ابحث عن لعبة', 'library.filter': 'عرض',
    'filter.all': 'الكل', 'filter.installed': 'على هذا الجهاز', 'filter.updates': 'التحديثات', 'filter.favorites': 'المفضلة',
    'library.none.search': 'لا توجد ألعاب تطابق بحثك.',
    'library.none.installed': 'لم تنزّل شيئًا بعد. اختر لعبة ونزّلها.',
    'library.none.updates': 'كل الألعاب محدّثة.',
    'library.none.favorites': 'لا توجد مفضلة بعد. اضغط على القلب في أي لعبة لتبقى هنا.',

    'downloads.title': 'التنزيلات', 'downloads.active': 'قيد التنفيذ', 'downloads.updates': 'التحديثات',
    'downloads.device': 'على هذا الجهاز', 'downloads.idle': 'لا يوجد تنزيل جارٍ.',
    'downloads.empty': 'لا توجد ألعاب على هذا الجهاز بعد.', 'downloads.browse': 'تصفّح المكتبة',
    'downloads.storage': 'التخزين', 'downloads.used': 'تشغل ألعابك {games}. المساحة المتاحة للتطبيق {free}.',
    'downloads.usedOnly': 'تشغل ألعابك {games}.', 'downloads.upToDate': 'كل الألعاب محدّثة.',
    'downloads.found': 'التحديثات المتاحة: {count}', 'downloads.checkOffline': 'أنت غير متصل، لذا لا يمكن البحث عن تحديثات.',
    'downloads.progress': '{done} من {total}',

    'settings.title': 'الإعدادات', 'settings.language': 'اللغة', 'settings.language.hint': 'تغيّر لغة المشغّل والألعاب التي تدعمها.',
    'settings.effects': 'المؤثرات البصرية', 'settings.effects.full': 'كاملة', 'settings.effects.calm': 'هادئة',
    'settings.effects.hint': 'الوضع الهادئ يوقف التوهج والحركة.',
    'settings.auto': 'تحديث الألعاب تلقائيًا', 'settings.auto.hint': 'تُنزَّل الإصدارات الجديدة أثناء فتح UTR Games.',
    'settings.install': 'تثبيت UTR Games', 'settings.install.button': 'ثبّت التطبيق',
    'settings.install.hint': 'يفتح في نافذة مستقلة ويساعد على الاحتفاظ بتنزيلاتك.',
    'settings.install.ios': 'في Safari اضغط على «مشاركة» ثم «إضافة إلى الشاشة الرئيسية».',
    'settings.install.other': 'من قائمة المتصفح اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».',
    'settings.install.done': 'UTR Games مثبّت.',
    'settings.protect': 'حماية التنزيلات', 'settings.protect.button': 'احمِها',
    'settings.protect.hint': 'يطلب من المتصفح عدم حذف ألعابك عند قلة المساحة.',
    'settings.protect.on': 'تنزيلاتك محمية.',
    'settings.protect.no': 'لم يسمح المتصفح بذلك بعد. تثبيت التطبيق يساعد غالبًا.',
    'settings.backup': 'نسخ التقدم احتياطيًا', 'settings.backup.hint': 'الحفظ وأفضل النتائج والمفضلة في ملف واحد.',
    'settings.backup.export': 'احفظ نسخة', 'settings.backup.import': 'استعد نسخة',
    'settings.backup.saved': 'حُفظت النسخة.', 'settings.backup.restored': 'استُعيدت النسخة.',
    'settings.backup.bad': 'هذا الملف ليس نسخة احتياطية من UTR Games.',
    'settings.reset': 'مسح كل شيء', 'settings.reset.button': 'امسح',
    'settings.reset.hint': 'يحذف الألعاب والحفظ والإعدادات من هذا الجهاز.',
    'settings.about': 'حول التطبيق', 'settings.about.version': 'إصدار المشغّل {version}',
    'settings.privacy': 'سياسة الخصوصية', 'settings.terms': 'شروط الاستخدام', 'settings.contact': 'تواصل معنا',

    'confirm.uninstall.title': 'إزالة {name}؟',
    'confirm.uninstall.text': 'تُحذف اللعبة من هذا الجهاز، ويمكنك تنزيلها من جديد.',
    'confirm.uninstall.saves': 'احذف أيضًا التقدم المحفوظ والنتائج',
    'confirm.cancel.title': 'إلغاء هذا التنزيل؟', 'confirm.cancel.text': 'تُحذف الملفات التي نُزّلت حتى الآن.',
    'confirm.reset.title': 'مسح كل شيء؟', 'confirm.reset.text': 'تُحذف كل الألعاب والحفظ والإعدادات على هذا الجهاز، ولا يمكن التراجع.',
    'confirm.restore.title': 'استعادة هذه النسخة؟', 'confirm.restore.text': 'يحل التقدم الموجود في الملف محل التقدم المطابق على هذا الجهاز.',

    'details.about': 'عن اللعبة', 'details.controls': 'طريقة اللعب', 'details.new': 'الجديد',

    'toast.installed': '{name} جاهزة للعب.', 'toast.updated': '{name} محدّثة الآن.',
    'toast.uninstalled': 'أُزيلت {name}.', 'toast.verified': 'كل الملفات سليمة.',
    'toast.repairing': 'جارٍ إصلاح الملفات: {count}', 'toast.copied': 'نُسخ الرابط.', 'toast.copyFail': 'تعذّر نسخ الرابط.',
    'toast.needDownload': 'نزّل اللعبة أولًا.', 'toast.erasing': 'جارٍ المسح…',

    'banner.offline': 'أنت غير متصل. الألعاب المُنزَّلة ما زالت تعمل.',
    'banner.update': 'يتوفر إصدار جديد من UTR Games.',
    'banner.preview': 'معاينة. التنزيلات والإعلانات محاكاة.',

    'age.title': 'في أي سنة وُلدت؟', 'age.text': 'يساعدنا هذا على عرض محتوى وإعلانات تناسبك. تبقى الإجابة على جهازك.',
    'age.choose': 'اختر السنة', 'age.continue': 'متابعة',
    'ad.sample': 'إعلان تجريبي', 'ad.sample.text': 'إعلانات فيديو AdMob الحقيقية تظهر في تطبيق أندرويد فقط.',
    'ad.wait': 'المكافأة بعد {n}', 'ad.claim': 'استلم المكافأة', 'ad.skip': 'إغلاق دون مكافأة',
    'settings.adPrivacy': 'خيارات خصوصية الإعلانات', 'settings.adPrivacy.hint': 'راجع ما وافقت عليه بشأن الإعلانات أو غيّره.',
    'settings.adPrivacy.button': 'إدارة الخيارات', 'settings.backup.notSaved': 'لم تُحفظ النسخة الاحتياطية.',

    'player.back': 'رجوع', 'player.restart': 'إعادة التشغيل', 'player.fullscreen': 'ملء الشاشة',
    'player.exitFullscreen': 'الخروج من ملء الشاشة', 'player.loading': 'جارٍ تشغيل {name}',
    'player.missing': 'بعض ملفات اللعبة مفقودة.',
  },
};

export const LANGUAGES = ['en', 'ar'];
let lang = 'en';
const locale = () => (lang === 'ar' ? 'ar-EG' : 'en');

export function setLanguage(next) {
  lang = LANGUAGES.includes(next) ? next : 'en';
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
}

export const language = () => lang;
export const isRtl = () => lang === 'ar';

export function t(key, values = {}) {
  const text = STRINGS[lang][key] ?? STRINGS.en[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (_, name) => values[name] ?? '');
}

/** Picks the current language from a catalog field that is a string or {en, ar}. */
export function pick(field) {
  if (!field) return '';
  if (typeof field === 'string') return field;
  return field[lang] || field.en || field.ar || '';
}

export const number = (value) => new Intl.NumberFormat(locale()).format(value);
export const yearText = (value) => new Intl.NumberFormat(locale(), { useGrouping: false }).format(value);
export const percent = (ratio) => new Intl.NumberFormat(locale(), { style: 'percent' }).format(Math.floor(ratio * 100) / 100);

export function size(bytes) {
  const units = ['byte', 'kilobyte', 'megabyte', 'gigabyte'];
  let value = Math.max(0, bytes || 0);
  let i = 0;
  while (value >= 1000 && i < units.length - 1) { value /= 1024; i++; }
  return new Intl.NumberFormat(locale(), {
    style: 'unit', unit: units[i], unitDisplay: 'short', maximumFractionDigits: i > 1 && value < 100 ? 1 : 0,
  }).format(value);
}

export function duration(seconds) {
  const minutes = Math.round(seconds / 60);
  const unit = (value, name) => new Intl.NumberFormat(locale(), { style: 'unit', unit: name, unitDisplay: 'short' }).format(value);
  if (seconds < 60) return unit(Math.round(seconds), 'second');
  if (minutes < 60) return unit(minutes, 'minute');
  return unit(Math.round(minutes / 6) / 10, 'hour');
}

export function date(value) {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '' : new Intl.DateTimeFormat(locale(), { dateStyle: 'medium' }).format(d);
}
