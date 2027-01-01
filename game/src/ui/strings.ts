import type { Lang } from '../core/contracts';

/* Every word the interface can show, in three scripts. `check: true` means a native speaker should read the Punjabi
   before anyone relies on it. {n} and friends are filled in by t(); {roar}, {heavy}... in prompts become key glyphs.
   The spoken lines are written for this game. */
export interface Entry { en: string; ar: string; gu: string; check?: true; }

export const STRINGS = {
  /* the film */
  title: { en: 'Lalkara', ar: 'للکارا', gu: 'ਲਲਕਾਰਾ' },
  hero: { en: 'Waryam', ar: 'وریام', gu: 'ਵਰਿਆਮ' },
  rival: { en: 'Shamsher Baaz', ar: 'شمشیر باز', gu: 'ਸ਼ਮਸ਼ੇਰ ਬਾਜ਼' },
  loading: { en: 'Threading the reel', ar: 'ریل چڑھ رہی اے', gu: 'ਰੀਲ ਚੜ੍ਹ ਰਹੀ ਏ', check: true },

  /* the censor card */
  certHead: { en: 'Certificate of exhibition', ar: 'نمائش دا سرٹیفکیٹ', gu: 'ਨੁਮਾਇਸ਼ ਦਾ ਸਰਟੀਫਿਕੇਟ', check: true },
  certLang: { en: 'Language', ar: 'بولی', gu: 'ਬੋਲੀ' },
  certLangVal: { en: 'Punjabi', ar: 'پنجابی', gu: 'ਪੰਜਾਬੀ' },
  certYear: { en: 'Year', ar: 'سال', gu: 'ਸਾਲ' },
  certReels: { en: 'Reels', ar: 'ریلاں', gu: 'ਰੀਲਾਂ' },
  certReelsVal: { en: '5. Reel 5 found in the tin, 1 to 4 missing.', ar: '۵۔ ڈبے وچوں ریل ۵ لبھی، ۱ توں ۴ گواچیاں۔', gu: '5। ਡੱਬੇ ਵਿੱਚੋਂ ਰੀਲ 5 ਲੱਭੀ, 1 ਤੋਂ 4 ਗੁਆਚੀਆਂ।', check: true },
  certNote: { en: 'Passed for adults. All blood is paint.', ar: 'صرف بالغاں لئی۔ سارا لہو رنگ اے۔', gu: 'ਸਿਰਫ਼ ਬਾਲਗਾਂ ਲਈ। ਸਾਰਾ ਲਹੂ ਰੰਗ ਏ।', check: true },
  certFlash: { en: 'This print has flashing frames. Options can reduce them.', ar: 'ایس فلم وچ تیز چمک اے۔ سیٹنگاں وچوں گھٹ کرو۔', gu: 'ਇਸ ਫ਼ਿਲਮ ਵਿੱਚ ਤੇਜ਼ ਚਮਕ ਏ। ਸੈਟਿੰਗਾਂ ਵਿੱਚੋਂ ਘੱਟ ਕਰੋ।', check: true },
  certStamp: { en: 'Passed', ar: 'منظور', gu: 'ਮਨਜ਼ੂਰ' },
  anyKey: { en: 'Click or press any key to run the film', ar: 'فلم چلان لئی کوئی بٹن دباؤ', gu: 'ਫ਼ਿਲਮ ਚਲਾਉਣ ਲਈ ਕੋਈ ਬਟਨ ਦਬਾਓ', check: true },

  anyTap: { en: 'Tap to run the film', ar: 'فلم چلان لئی ہتھ لاؤ', gu: 'ਫ਼ਿਲਮ ਚਲਾਉਣ ਲਈ ਹੱਥ ਲਾਓ', check: true },

  /* menus */
  start: { en: 'Start the duel', ar: 'مقابلہ شروع کرو', gu: 'ਮੁਕਾਬਲਾ ਸ਼ੁਰੂ ਕਰੋ' },
  options: { en: 'Options', ar: 'سیٹنگاں', gu: 'ਸੈਟਿੰਗਾਂ' },
  controls: { en: 'Controls', ar: 'کنٹرول', gu: 'ਕੰਟਰੋਲ' },
  paused: { en: 'Reel stopped', ar: 'ریل رُکی اے', gu: 'ਰੀਲ ਰੁਕੀ ਏ', check: true },
  resume: { en: 'Resume', ar: 'جاری رکھو', gu: 'ਜਾਰੀ ਰੱਖੋ' },
  photo: { en: 'Photo mode', ar: 'فوٹو موڈ', gu: 'ਫੋਟੋ ਮੋਡ' },
  restart: { en: 'Start the duel again', ar: 'مقابلہ مُڑ شروع کرو', gu: 'ਮੁਕਾਬਲਾ ਮੁੜ ਸ਼ੁਰੂ ਕਰੋ' },
  toTitle: { en: 'Back to the poster', ar: 'پوسٹر تے واپس', gu: 'ਪੋਸਟਰ ’ਤੇ ਵਾਪਸ', check: true },
  back: { en: 'Back', ar: 'واپس', gu: 'ਵਾਪਸ' },
  photoHint: { en: '{photo} returns to the duel', ar: '{photo} مقابلے ول واپس', gu: '{photo} ਮੁਕਾਬਲੇ ਵੱਲ ਵਾਪਸ', check: true },
  photoTap: { en: 'Tap anywhere to go back', ar: 'واپس جان لئی کِتے وی ہتھ لاؤ', gu: 'ਵਾਪਸ ਜਾਣ ਲਈ ਕਿਤੇ ਵੀ ਹੱਥ ਲਾਓ', check: true },
  pauseName: { en: 'Pause', ar: 'روک دیو', gu: 'ਰੋਕ ਦਿਓ', check: true },
  fullscreen: { en: 'Full screen', ar: 'پوری سکرین', gu: 'ਪੂਰੀ ਸਕਰੀਨ', check: true },
  hintPick: { en: 'choose', ar: 'چُنو', gu: 'ਚੁਣੋ' },
  hintChange: { en: 'change', ar: 'بدلو', gu: 'ਬਦਲੋ' },
  hintOk: { en: 'select', ar: 'ٹھیک', gu: 'ਠੀਕ', check: true },
  hintBack: { en: 'back', ar: 'واپس', gu: 'ਵਾਪਸ' },

  /* options */
  optRival: { en: 'Rival', ar: 'ویری', gu: 'ਵੈਰੀ', check: true },
  lvEasy: { en: 'Shagird', ar: 'شاگرد', gu: 'ਸ਼ਾਗਿਰਦ', check: true },
  lvNormal: { en: 'Jatt', ar: 'جٹ', gu: 'ਜੱਟ', check: true },
  lvHard: { en: 'Ustad', ar: 'اُستاد', gu: 'ਉਸਤਾਦ', check: true },
  lvEasyNote: { en: 'Learning. Slow wind-ups, wide timing.', ar: 'سِکھن لئی۔ ہولے وار، کھُلا ویلا۔', gu: 'ਸਿੱਖਣ ਲਈ। ਹੌਲੇ ਵਾਰ, ਖੁੱਲ੍ਹਾ ਵੇਲਾ।', check: true },
  lvNormalNote: { en: 'The duel as it was meant.', ar: 'مقابلہ، جیویں ہونا چاہیدا اے۔', gu: 'ਮੁਕਾਬਲਾ, ਜਿਵੇਂ ਹੋਣਾ ਚਾਹੀਦਾ ਏ।', check: true },
  lvHardNote: { en: 'Fast, exact, unforgiving.', ar: 'تیز، پکا، معافی کوئی نہیں۔', gu: 'ਤੇਜ਼, ਪੱਕਾ, ਮਾਫ਼ੀ ਕੋਈ ਨਹੀਂ।', check: true },
  nextDuel: { en: 'From the next duel.', ar: 'اگلے مقابلے توں۔', gu: 'ਅਗਲੇ ਮੁਕਾਬਲੇ ਤੋਂ।', check: true },
  optFlashes: { en: 'Reduce flashes', ar: 'چمک گھٹاؤ', gu: 'ਚਮਕ ਘਟਾਓ', check: true },
  optHitstop: { en: 'Hit stop', ar: 'وار دا ٹھہراؤ', gu: 'ਵਾਰ ਦਾ ਠਹਿਰਾਅ', check: true },
  optShake: { en: 'Screen shake', ar: 'سکرین دا ہِلنا', gu: 'ਸਕਰੀਨ ਦਾ ਹਿੱਲਣਾ', check: true },
  optMaster: { en: 'Volume', ar: 'آواز', gu: 'ਆਵਾਜ਼' },
  optMusic: { en: 'Dhol and drone', ar: 'ڈھول تے سُر', gu: 'ਢੋਲ ਤੇ ਸੁਰ', check: true },
  optSfx: { en: 'Blows and voices', ar: 'وار تے بولاں دی آواز', gu: 'ਵਾਰ ਤੇ ਬੋਲਾਂ ਦੀ ਆਵਾਜ਼', check: true },
  optSubtitles: { en: 'Subtitles', ar: 'لکھے ہوئے بول', gu: 'ਲਿਖੇ ਹੋਏ ਬੋਲ', check: true },
  optLang: { en: 'Language', ar: 'بولی', gu: 'ਬੋਲੀ' },
  optArena: { en: 'Light, from the next duel', ar: 'ویلا، اگلے مقابلے توں', gu: 'ਵੇਲਾ, ਅਗਲੇ ਮੁਕਾਬਲੇ ਤੋਂ', check: true },
  optHints: { en: 'Show hints again', ar: 'اشارے مُڑ وکھاؤ', gu: 'ਇਸ਼ਾਰੇ ਮੁੜ ਵਿਖਾਓ', check: true },
  done: { en: 'Done', ar: 'ہو گیا', gu: 'ਹੋ ਗਿਆ' },
  dusk: { en: 'Dusk', ar: 'شام', gu: 'ਸ਼ਾਮ' },
  dawn: { en: 'Dawn', ar: 'سویر', gu: 'ਸਵੇਰ' },
  on: { en: 'On', ar: 'چالو', gu: 'ਚਾਲੂ' },
  off: { en: 'Off', ar: 'بند', gu: 'ਬੰਦ' },

  /* verbs and meters */
  move: { en: 'Move', ar: 'ٹرو', gu: 'ਤੁਰੋ', check: true },
  vaar: { en: 'Vaar', ar: 'وار', gu: 'ਵਾਰ' },
  heavy: { en: 'Heavy', ar: 'بھارا وار', gu: 'ਭਾਰਾ ਵਾਰ' },
  rok: { en: 'Rok', ar: 'روک', gu: 'ਰੋਕ' },
  dodge: { en: 'Dodge', ar: 'جھکانی', gu: 'ਝਕਾਨੀ', check: true },
  bharak: { en: 'Bharak', ar: 'بڑھک', gu: 'ਬੜ੍ਹਕ' },
  dum: { en: 'Dum', ar: 'دم', gu: 'ਦਮ' },
  josh: { en: 'Josh', ar: 'جوش', gu: 'ਜੋਸ਼' },
  taal: { en: 'Taal', ar: 'تال', gu: 'ਤਾਲ' },
  moveNote: { en: 'Distance is a defence. Step out of reach and his blow falls short.', ar: 'پہلا بچاء دوری اے۔ پِچھے ہٹو تے وار خالی جاوے۔', gu: 'ਪਹਿਲਾ ਬਚਾਅ ਦੂਰੀ ਏ। ਪਿੱਛੇ ਹਟੋ ਤੇ ਵਾਰ ਖ਼ਾਲੀ ਜਾਵੇ।', check: true },
  vaarNote: { en: 'Quick cut, three in a chain. For when he has missed or is reeling.', ar: 'تیز وار، تِن لگاتار۔ جدوں اوہ کھُنجے یا ڈولے۔', gu: 'ਤੇਜ਼ ਵਾਰ, ਤਿੰਨ ਲਗਾਤਾਰ। ਜਦੋਂ ਉਹ ਖੁੰਝੇ ਜਾਂ ਡੋਲੇ।', check: true },
  heavyNote: { en: 'Slow and hard. Hold it with 1 Josh to break a guard. Finishes a broken man.', ar: 'ہولی پر بھارا۔ اِک جوش نال دبائی رکھو تے روک ٹُٹے۔ دم ٹُٹے نوں مُکاؤ۔', gu: 'ਹੌਲੀ ਪਰ ਭਾਰਾ। ਇੱਕ ਜੋਸ਼ ਨਾਲ ਦਬਾਈ ਰੱਖੋ ਤੇ ਰੋਕ ਟੁੱਟੇ। ਦਮ ਟੁੱਟੇ ਨੂੰ ਮੁਕਾਓ।', check: true },
  rokNote: { en: 'Hold to stop every Vaar and plain heavy. Tap as the blow lands and he reels.', ar: 'دبائی رکھو، ہر وار تے بھارا وار رُکے۔ لگن ویلے دباؤ تے اوہ ڈولے۔', gu: 'ਦਬਾਈ ਰੱਖੋ, ਹਰ ਵਾਰ ਤੇ ਭਾਰਾ ਵਾਰ ਰੁਕੇ। ਲੱਗਣ ਵੇਲੇ ਦਬਾਓ ਤੇ ਉਹ ਡੋਲੇ।', check: true },
  dodgeNote: { en: 'For the glowing blade, which breaks a guard. Move toward him to pass through.', ar: 'چمکدے گنڈاسے لئی، جیہڑا روک بھن دیندا اے۔ اوہدے ول جاؤ تے وچوں لنگھو۔', gu: 'ਚਮਕਦੇ ਗੰਡਾਸੇ ਲਈ, ਜਿਹੜਾ ਰੋਕ ਭੰਨ ਦਿੰਦਾ ਏ। ਉਹਦੇ ਵੱਲ ਜਾਓ ਤੇ ਵਿੱਚੋਂ ਲੰਘੋ।', check: true },
  bharakNote: { en: 'Costs 1 Josh. Staggers him up close, or frees you once when broken.', ar: 'اِک جوش لگدا۔ نیڑے آوے تے ڈولدا اے، دم ٹُٹے تے اِک واری چھڈاندی اے۔', gu: 'ਇੱਕ ਜੋਸ਼ ਲੱਗਦਾ। ਨੇੜੇ ਆਵੇ ਤੇ ਡੋਲਦਾ ਏ, ਦਮ ਟੁੱਟੇ ਤੇ ਇੱਕ ਵਾਰੀ ਛੁਡਾਉਂਦੀ ਏ।', check: true },
  dumNote: { en: 'Breath. At nothing a man is broken. Step away and rest, and it returns.', ar: 'ساہ۔ مُک جاوے تے بندہ ٹُٹ گیا۔ پِچھے ہٹ کے ساہ لو تے مُڑ آوے۔', gu: 'ਸਾਹ। ਮੁੱਕ ਜਾਵੇ ਤੇ ਬੰਦਾ ਟੁੱਟ ਗਿਆ। ਪਿੱਛੇ ਹਟ ਕੇ ਸਾਹ ਲਓ ਤੇ ਮੁੜ ਆਵੇ।', check: true },
  joshNote: { en: 'Fervour. Earned by clean hits and perfect timing.', ar: 'صاف وار تے پورے ویلے نال مِلدا اے۔', gu: 'ਸਾਫ਼ ਵਾਰ ਤੇ ਪੂਰੇ ਵੇਲੇ ਨਾਲ ਮਿਲਦਾ ਏ।', check: true },
  taalNote: { en: 'The dhol. A blow that lands as the ring closes on the drum hits harder.', ar: 'ڈھول۔ جدوں گھیرا ڈھول تے بند ہووے، اودوں دا وار ہور بھارا۔', gu: 'ਢੋਲ। ਜਦੋਂ ਘੇਰਾ ਢੋਲ ’ਤੇ ਬੰਦ ਹੋਵੇ, ਉਦੋਂ ਦਾ ਵਾਰ ਹੋਰ ਭਾਰਾ।', check: true },

  /* prompts over the fight */
  pWalk: { en: '{right} Walk in', ar: '{right} اگے ودھو', gu: '{right} ਅੱਗੇ ਵਧੋ' },
  pBreath: { en: 'Hold {roar} to draw breath', ar: '{roar} دبا کے ساہ بھرو', gu: '{roar} ਦਬਾ ਕੇ ਸਾਹ ਭਰੋ', check: true },
  pWait: { en: 'Keep holding. Watch for his flinch.', ar: 'دبائی رکھو۔ اوہدا تربھکنا ویکھو۔', gu: 'ਦਬਾਈ ਰੱਖੋ। ਉਹਦਾ ਤ੍ਰਭਕਣਾ ਵੇਖੋ।', check: true },
  pRelease: { en: 'Let go of {roar}!', ar: '{roar} چھڈو!', gu: '{roar} ਛੱਡੋ!' },
  pFinish: { en: 'Hold {heavy}', ar: '{heavy} دبائی رکھو', gu: '{heavy} ਦਬਾਈ ਰੱਖੋ', check: true },
  pBreakFree: { en: '{roar} Roar yourself free', ar: '{roar} بڑھک مارو', gu: '{roar} ਬੜ੍ਹਕ ਮਾਰੋ' },
  broken: { en: 'Broken', ar: 'دم ٹُٹ گیا', gu: 'ਦਮ ਟੁੱਟ ਗਿਆ', check: true },

  /* the coach: one line, when it is needed */
  cRok: { en: 'Hold {rok} to Rok. A raised shaft stops his cuts.', ar: '{rok} دبائی رکھو تے روکو۔ چُکیا ڈنڈا اوہدے وار روکدا اے۔', gu: '{rok} ਦਬਾਈ ਰੱਖੋ ਤੇ ਰੋਕੋ। ਚੁੱਕਿਆ ਡੰਡਾ ਉਹਦੇ ਵਾਰ ਰੋਕਦਾ ਏ।', check: true },
  cTap: { en: 'Tap {rok} as the ring closes. A perfect Rok opens him.', ar: 'گھیرا بند ہوندیاں ای {rok} دباؤ۔ پوری روک اوہنوں کھول دیندی اے۔', gu: 'ਘੇਰਾ ਬੰਦ ਹੁੰਦਿਆਂ ਈ {rok} ਦਬਾਓ। ਪੂਰੀ ਰੋਕ ਉਹਨੂੰ ਖੋਲ੍ਹ ਦਿੰਦੀ ਏ।', check: true },
  cGlow: { en: 'The glowing blade breaks a guard. {dodge} to dodge it.', ar: 'چمکدا گنڈاسا روک بھن دیندا اے۔ {dodge} نال بچو۔', gu: 'ਚਮਕਦਾ ਗੰਡਾਸਾ ਰੋਕ ਭੰਨ ਦਿੰਦਾ ਏ। {dodge} ਨਾਲ ਬਚੋ।', check: true },
  cBreath: { en: 'Out of breath. Step back and it returns.', ar: 'ساہ مُک رہیا اے۔ پِچھے ہٹو، مُڑ آوے گا۔', gu: 'ਸਾਹ ਮੁੱਕ ਰਿਹਾ ਏ। ਪਿੱਛੇ ਹਟੋ, ਮੁੜ ਆਵੇਗਾ।', check: true },
  cBharak: { en: '{roar} Bharak: spend a pip to stagger him.', ar: '{roar} بڑھک: اِک جوش لاؤ تے اوہ ڈول جاوے۔', gu: '{roar} ਬੜ੍ਹਕ: ਇੱਕ ਜੋਸ਼ ਲਾਓ ਤੇ ਉਹ ਡੋਲ ਜਾਵੇ।', check: true },

  /* spoken lines */
  sayStare0: { en: 'I said I would come alone. Count the men behind me.', ar: 'میں آکھیا سی کلّا آواں گا۔ میرے پِچھے بندے گِن لے۔', gu: 'ਮੈਂ ਆਖਿਆ ਸੀ ਕੱਲਾ ਆਵਾਂਗਾ। ਮੇਰੇ ਪਿੱਛੇ ਬੰਦੇ ਗਿਣ ਲੈ।', check: true },
  sayStare1: { en: 'My word brought me here, Waryam. What brought you?', ar: 'مینوں میری زبان لیائی اے، وریام۔ تینوں کی لیایا؟', gu: 'ਮੈਨੂੰ ਮੇਰੀ ਜ਼ਬਾਨ ਲਿਆਈ ਏ, ਵਰਿਆਮ। ਤੈਨੂੰ ਕੀ ਲਿਆਇਆ?', check: true },
  sayOpen0: { en: 'Baaz! My father’s field wants its water back!', ar: 'باز! میرے پیو دی پَیلی اپنا پانی منگدی اے!', gu: 'ਬਾਜ਼! ਮੇਰੇ ਪਿਓ ਦੀ ਪੈਲੀ ਆਪਣਾ ਪਾਣੀ ਮੰਗਦੀ ਏ!', check: true },
  sayOpen1: { en: 'Bring your ledger, Baaz! I will settle it standing!', ar: 'اپنی وہی لے آ، باز! حساب کھلو کے ہووے گا!', gu: 'ਆਪਣੀ ਵਹੀ ਲੈ ਆ, ਬਾਜ਼! ਹਿਸਾਬ ਖਲੋ ਕੇ ਹੋਵੇਗਾ!', check: true },
  sayHero0: { en: 'The mustard has heard your name. Now hear mine!', ar: 'سرھوں نے تیرا ناں سُن لیا۔ ہُن میرا سُن!', gu: 'ਸਰ੍ਹੋਂ ਨੇ ਤੇਰਾ ਨਾਂ ਸੁਣ ਲਿਆ। ਹੁਣ ਮੇਰਾ ਸੁਣ!', check: true },
  sayHero1: { en: 'Come closer! The ground is mine up to my shoulders!', ar: 'نیڑے آ! ایہہ مٹی موڈھیاں تائیں میری اے!', gu: 'ਨੇੜੇ ਆ! ਇਹ ਮਿੱਟੀ ਮੋਢਿਆਂ ਤਾਈਂ ਮੇਰੀ ਏ!', check: true },
  sayHero2: { en: 'I am still standing!', ar: 'میں حالے کھلوتا آں!', gu: 'ਮੈਂ ਹਾਲੇ ਖਲੋਤਾ ਆਂ!', check: true },
  sayRival0: { en: 'Whoever shouts at Baaz answers to Baaz!', ar: 'جیہڑا باز نوں للکارے، باز نوں جواب دیوے!', gu: 'ਜਿਹੜਾ ਬਾਜ਼ ਨੂੰ ਲਲਕਾਰੇ, ਬਾਜ਼ ਨੂੰ ਜਵਾਬ ਦੇਵੇ!', check: true },
  sayRival1: { en: 'I gave you one warning. That was it!', ar: 'اِک واری سمجھایا سی۔ بس اوہو ای سی!', gu: 'ਇੱਕ ਵਾਰੀ ਸਮਝਾਇਆ ਸੀ। ਬੱਸ ਉਹੋ ਈ ਸੀ!', check: true },

  /* the result */
  interval: { en: 'Interval', ar: 'وقفہ', gu: 'ਇੰਟਰਵਲ', check: true },
  won: { en: 'The field is yours', ar: 'پَیلی تیری ہوئی', gu: 'ਪੈਲੀ ਤੇਰੀ ਹੋਈ', check: true },
  lost: { en: 'Baaz kept his word', ar: 'باز نے زبان نبھائی', gu: 'ਬਾਜ਼ ਨੇ ਜ਼ਬਾਨ ਨਿਭਾਈ', check: true },
  rematch: { en: 'Rematch', ar: 'مُڑ مقابلہ', gu: 'ਮੁੜ ਮੁਕਾਬਲਾ' },
  rematchAs: { en: 'Rematch against {level}', ar: 'مُڑ مقابلہ: {level}', gu: 'ਮੁੜ ਮੁਕਾਬਲਾ: {level}', check: true },
  tryUp: { en: 'He was holding back. Try {level}.', ar: 'اوہ ہتھ ہولا رکھدا سی۔ ہُن {level} ویکھ۔', gu: 'ਉਹ ਹੱਥ ਹੌਲਾ ਰੱਖਦਾ ਸੀ। ਹੁਣ {level} ਵੇਖ।', check: true },
  tryTop: { en: 'He has one more gear. Try {level}.', ar: 'حالے اوہدا پورا زور باقی اے۔ ہُن {level} ویکھ۔', gu: 'ਹਾਲੇ ਉਹਦਾ ਪੂਰਾ ਜ਼ੋਰ ਬਾਕੀ ਏ। ਹੁਣ {level} ਵੇਖ।', check: true },
  tryDown: { en: 'He has your measure. {level} gives more time.', ar: 'اج اوہ بھارا اے۔ {level} نال ویلا ودھ مِلدا اے۔', gu: 'ਅੱਜ ਉਹ ਭਾਰਾ ਏ। {level} ਨਾਲ ਵੇਲਾ ਵੱਧ ਮਿਲਦਾ ਏ।', check: true },
  tally: { en: 'Won {w}, lost {l}', ar: 'جِتے {w}، ہارے {l}', gu: 'ਜਿੱਤੇ {w}, ਹਾਰੇ {l}' },
  stTime: { en: 'Time', ar: 'ویلا', gu: 'ਸਮਾਂ' },
  stLanded: { en: 'Clean hits', ar: 'صاف وار', gu: 'ਸਾਫ਼ ਵਾਰ' },
  stTaken: { en: 'Hits taken', ar: 'کھادے وار', gu: 'ਖਾਧੇ ਵਾਰ', check: true },
  stPerfect: { en: 'Perfect timing', ar: 'پورے ویلے', gu: 'ਪੂਰੇ ਵੇਲੇ', check: true },
  stBeat: { en: 'On the beat', ar: 'تال تے', gu: 'ਤਾਲ ’ਤੇ' },

  /* why you lost: when his blows landed ({n} is already a word in English) */
  whyIdle: { en: '{n} of his hits landed while you stood still.', ar: 'اوہدے {n} وار اودوں لگے جدوں تُوں کھلوتا سی۔', gu: 'ਉਹਦੇ {n} ਵਾਰ ਉਦੋਂ ਲੱਗੇ ਜਦੋਂ ਤੂੰ ਖਲੋਤਾ ਸੀ।', check: true },
  whyWalk: { en: '{n} of his hits landed while you were walking.', ar: 'اوہدے {n} وار اودوں لگے جدوں تُوں ٹر رہیا سی۔', gu: 'ਉਹਦੇ {n} ਵਾਰ ਉਦੋਂ ਲੱਗੇ ਜਦੋਂ ਤੂੰ ਤੁਰ ਰਿਹਾ ਸੀ।', check: true },
  whyStartup: { en: '{n} of his hits landed while you were winding up a blow.', ar: 'اوہدے {n} وار اودوں لگے جدوں تُوں وار چُک رہیا سی۔', gu: 'ਉਹਦੇ {n} ਵਾਰ ਉਦੋਂ ਲੱਗੇ ਜਦੋਂ ਤੂੰ ਵਾਰ ਚੁੱਕ ਰਿਹਾ ਸੀ।', check: true },
  whyRecovery: { en: '{n} of his hits landed while your blade was still down.', ar: 'اوہدے {n} وار اودوں لگے جدوں تیرا گنڈاسا تھلے سی۔', gu: 'ਉਹਦੇ {n} ਵਾਰ ਉਦੋਂ ਲੱਗੇ ਜਦੋਂ ਤੇਰਾ ਗੰਡਾਸਾ ਥੱਲੇ ਸੀ।', check: true },
  whyGuard: { en: '{n} of his hits went through your guard.', ar: 'اوہدے {n} وار تیری روک بھن کے لنگھے۔', gu: 'ਉਹਦੇ {n} ਵਾਰ ਤੇਰੀ ਰੋਕ ਭੰਨ ਕੇ ਲੰਘੇ।', check: true },
  whyDodge: { en: '{n} of his hits caught you at the end of a dodge.', ar: 'اوہدے {n} وار جھکانی مُکدیاں ای لگے۔', gu: 'ਉਹਦੇ {n} ਵਾਰ ਝਕਾਨੀ ਮੁੱਕਦਿਆਂ ਈ ਲੱਗੇ।', check: true },
  whyRoar: { en: '{n} of his hits landed in the middle of your Bharak.', ar: 'اوہدے {n} وار تیری بڑھک وچکار لگے۔', gu: 'ਉਹਦੇ {n} ਵਾਰ ਤੇਰੀ ਬੜ੍ਹਕ ਵਿਚਕਾਰ ਲੱਗੇ।', check: true },
  whyNone: { en: 'He wore your breath down before you found his rhythm.', ar: 'تیرے سمجھن توں پہلاں اوہنے تیرا دم مُکا دتا۔', gu: 'ਤੇਰੇ ਸਮਝਣ ਤੋਂ ਪਹਿਲਾਂ ਉਹਨੇ ਤੇਰਾ ਦਮ ਮੁਕਾ ਦਿੱਤਾ।', check: true },
  whyNoRok: { en: 'You stopped {b} of his {m} blows. Hold {rok} when he swings: Rok stops his cuts.', ar: 'اوہدے {m} واراں وچوں تُوں {b} روکے۔ جدوں اوہ وار کرے {rok} دبائی رکھ۔', gu: 'ਉਹਦੇ {m} ਵਾਰਾਂ ਵਿੱਚੋਂ ਤੂੰ {b} ਰੋਕੇ। ਜਦੋਂ ਉਹ ਵਾਰ ਕਰੇ {rok} ਦਬਾਈ ਰੱਖ।', check: true },
  /* what to do about it */
  doLight: { en: 'His quick cuts come in strings: hold Rok until the pause.', ar: 'تیز وار لگاتار آندے نیں: رُکن تائیں روک رکھ۔', gu: 'ਤੇਜ਼ ਵਾਰ ਲਗਾਤਾਰ ਆਉਂਦੇ ਨੇ: ਰੁਕਣ ਤਾਈਂ ਰੋਕ ਰੱਖ।', check: true },
  doHeavy: { en: 'Watch for the back foot: that is his heavy.', ar: 'پِچھلا پیر ویکھ: اوہ بھارا وار اے۔', gu: 'ਪਿਛਲਾ ਪੈਰ ਵੇਖ: ਉਹ ਭਾਰਾ ਵਾਰ ਏ।', check: true },
  doUnblockable: { en: 'When he coils low, do not guard. Dodge through him.', ar: 'جدوں اوہ نیواں ہووے، روک نہ۔ وچوں لنگھ جا۔', gu: 'ਜਦੋਂ ਉਹ ਨੀਵਾਂ ਹੋਵੇ, ਰੋਕ ਨਾ। ਵਿੱਚੋਂ ਲੰਘ ਜਾ।', check: true },
  doRoar: { en: 'When he fills his chest, step back out of the roar.', ar: 'جدوں اوہ ساہ بھرے، پِچھے ہٹ جا۔', gu: 'ਜਦੋਂ ਉਹ ਸਾਹ ਭਰੇ, ਪਿੱਛੇ ਹਟ ਜਾ।', check: true },
  doRecovery: { en: 'Stop the string when the first cut misses.', ar: 'پہلا وار خالی جاوے تے رُک جا۔', gu: 'ਪਹਿਲਾ ਵਾਰ ਖ਼ਾਲੀ ਜਾਵੇ ਤੇ ਰੁਕ ਜਾ।', check: true },
  doDodge: { en: 'Dodge as he swings, not before.', ar: 'جدوں وار آوے اودوں جھکانی دے، پہلاں نہیں۔', gu: 'ਜਦੋਂ ਵਾਰ ਆਵੇ ਉਦੋਂ ਝਕਾਨੀ ਦੇ, ਪਹਿਲਾਂ ਨਹੀਂ।', check: true },
  doOwnRoar: { en: 'Roar from further off, or when he is reeling.', ar: 'دوروں بڑھک مار، یا جدوں اوہ ڈولے۔', gu: 'ਦੂਰੋਂ ਬੜ੍ਹਕ ਮਾਰ, ਜਾਂ ਜਦੋਂ ਉਹ ਡੋਲੇ।', check: true },
  doAny: { en: 'Wait for his swing, then answer it.', ar: 'اوہدا وار آن دے، فیر جواب دے۔', gu: 'ਉਹਦਾ ਵਾਰ ਆਉਣ ਦੇ, ਫੇਰ ਜਵਾਬ ਦੇ।', check: true },
  /* why you won */
  winRok: { en: '{n} perfect Rok opened him up.', ar: '{n} پوری روک نے اوہنوں کھول دتا۔', gu: '{n} ਪੂਰੀ ਰੋਕ ਨੇ ਉਹਨੂੰ ਖੋਲ੍ਹ ਦਿੱਤਾ।', check: true },
  winDodge: { en: '{n} perfect dodge left him cutting at ink.', ar: '{n} پوری جھکانی، تے اوہ سیاہی وڈھدا رہیا۔', gu: '{n} ਪੂਰੀ ਝਕਾਨੀ, ਤੇ ਉਹ ਸਿਆਹੀ ਵੱਢਦਾ ਰਿਹਾ।', check: true },
  winBeat: { en: '{n} of your hits landed on the beat of the dhol.', ar: 'تیرے {n} وار ڈھول دی تال تے لگے۔', gu: 'ਤੇਰੇ {n} ਵਾਰ ਢੋਲ ਦੀ ਤਾਲ ’ਤੇ ਲੱਗੇ।', check: true },
  winHits: { en: '{n} clean hits, and he ran out of breath first.', ar: '{n} صاف وار، تے پہلاں اوہدا دم مُکیا۔', gu: '{n} ਸਾਫ਼ ਵਾਰ, ਤੇ ਪਹਿਲਾਂ ਉਹਦਾ ਦਮ ਮੁੱਕਿਆ।', check: true },
  winAny: { en: 'He ran out of breath before you did.', ar: 'اوہدا دم تیرے توں پہلاں مُکیا۔', gu: 'ਉਹਦਾ ਦਮ ਤੇਰੇ ਤੋਂ ਪਹਿਲਾਂ ਮੁੱਕਿਆ।', check: true },
} satisfies Record<string, Entry>;

export type StringKey = keyof typeof STRINGS;
/** English first, then the scripts by their own names, so anyone who lands in the wrong one can find the way back. */
export const LANG_NAMES: Record<Lang, string> = { en: 'English', 'pa-Arab': 'شاہ مُکھی', 'pa-Guru': 'ਗੁਰਮੁਖੀ' };
export const LANGS: Lang[] = ['en', 'pa-Arab', 'pa-Guru'];
export const isRtl = (l: Lang) => l === 'pa-Arab';

const FIELD: Record<Lang, 'en' | 'ar' | 'gu'> = { en: 'en', 'pa-Arab': 'ar', 'pa-Guru': 'gu' };
export function t(lang: Lang, key: StringKey, vars?: Record<string, string | number>): string {
  const e: Entry = STRINGS[key];
  const s = e[FIELD[lang]] || e.en;
  return vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : s;
}

export type Token = { text: string } | { glyph: string };
/** Split "Hold {roar} to draw breath" into words and key glyphs. */
export function tokens(s: string): Token[] {
  return s.split(/(\{\w+\})/).map(p => p.trim()).filter(Boolean).map(p => (p[0] === '{' ? { glyph: p.slice(1, -1) } : { text: p }));
}

const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
export const count = (lang: Lang, n: number) => (lang === 'en' ? WORDS[n] ?? String(n) : isRtl(lang) ? n.toLocaleString('fa') : String(n));
