export type SceneMode = 'plta' | 'smarthome';

export type ApplianceId = 'kulkas' | 'blender' | 'kipas' | 'speaker';

export type PltaFocusId = 'overview' | 'dam' | 'turbine' | 'sutet' | 'village';

export interface CameraPreset {
  position: [number, number, number];
  target: [number, number, number];
}

export interface ApplianceSpec {
  id: ApplianceId;
  name: string;
  room: string;
  energyFlow: string;
  keyComponent: string;
  shortDesc: string;
  xrayDetails: string[];
  camera: CameraPreset;
}

export interface TourMidCue {
  atSec: number;
  camera?: CameraPreset;
  damOpenTarget?: number;
  applianceFocus?: ApplianceId | null;
  enableXray?: boolean;
  subtitle?: string;
}

export interface TourStep {
  id: string;
  scene: SceneMode;
  title: string;
  subtitle: string;
  narration: string;
  audioUrl: string;
  durationSec: number;
  camera: CameraPreset;
  damOpenTarget?: number;
  applianceFocus?: ApplianceId | null;
  enableXray?: boolean;
  midCues?: TourMidCue[];
}

export interface QuizQuestion {
  id: string;
  scene: SceneMode;
  topicTag: string;
  relatedTarget?: ApplianceId | 'plta';
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface VoiceoverSegment {
  id: string;
  sceneLabel: string;
  timeRange: string;
  title: string;
  cameraCue: string;
  intonationNote: string;
  script: string;
  audioUrl: string;
}

export const PLTA_CAMERAS: Record<PltaFocusId, CameraPreset> = {
  overview: { position: [26, 18.5, 28], target: [1.5, 2.8, 0] },
  dam: { position: [-29, 20.5, 37], target: [-13.5, 4.2, 0] },
  turbine: { position: [-3.2, 5.8, 12.8], target: [-6.4, 2.2, 1.4] },
  sutet: { position: [7, 13.5, 17], target: [5, 7, -1] },
  village: { position: [24, 9.5, 15], target: [16.5, 2.2, 0.5] },
};

export const SMARTHOME_OVERVIEW_CAMERA: CameraPreset = {
  position: [11.5, 9.2, 12.2],
  target: [0, 1.8, 0],
};

export const APPLIANCE_SPECS: Record<ApplianceId, ApplianceSpec> = {
  kulkas: {
    id: 'kulkas',
    name: 'Kulkas Pintar',
    room: 'Dapur',
    energyFlow: 'Listrik -> Gerak (Kompresor) -> Pemindahan Panas',
    keyComponent: 'Motor Kompresor & Pipa Kondensor/Evaporator',
    shortDesc:
      'Motor listrik memutar kompresor untuk memompa zat pendingin, menyerap panas dari dalam kulkas lalu membuangnya ke belakang.',
    xrayDetails: [
      'Kumparan tembaga & magnet di kompresor mengubah listrik menjadi gerakan pompa.',
      'Pipa merah (kondensor) melepaskan panas ke udara luar.',
      'Pipa biru (evaporator) menyerap panas sehingga makanan tetap dingin.',
    ],
    camera: { position: [-1.2, 3.2, 4.4], target: [-3.9, 2.2, -1.8] },
  },
  blender: {
    id: 'blender',
    name: 'Blender Dapur',
    room: 'Dapur',
    energyFlow: 'Listrik -> Gerak (Kinetik) + Bunyi',
    keyComponent: 'Motor Listrik Universal (Magnet Stator & Rotor Kumparan)',
    shortDesc:
      'Arus listrik masuk ke kumparan tembaga di antara magnet permanen, menghasilkan gaya elektromagnetik yang memutar bilah pisau sangat cepat.',
    xrayDetails: [
      'Magnet permanen (kutub Utara merah & Selatan biru) membentuk medan magnet tetap.',
      'Rotor berkumparan tembaga berputar kencang saat dialiri listrik.',
      'Poros baja meneruskan putaran motor ke pisau untuk menghaluskan buah.',
    ],
    camera: { position: [-0.2, 3.2, 3.5], target: [-1.45, 2.0, -2.5] },
  },
  kipas: {
    id: 'kipas',
    name: 'Kipas Angin Berdiri',
    room: 'Ruang Tamu',
    energyFlow: 'Listrik -> Gerak (Putaran Baling & Angin)',
    keyComponent: 'Dinamo Motor Induksi & Rotor Magnetik',
    shortDesc:
      'Motor listrik di kepala kipas mengubah energi listrik menjadi energi gerak putar pada baling-baling untuk mendorong aliran udara.',
    xrayDetails: [
      'Stator berkumparan tembaga menciptakan medan magnet putar saat listrik menyala.',
      'Rotor di tengah ikut berputar dan menggerakkan 5 bilah baling-baling.',
      'Putaran baling mendorong molekul udara menciptakan hembusan angin sejuk.',
    ],
    camera: { position: [1.0, 3.3, 5.2], target: [4.0, 2.35, -1.5] },
  },
  speaker: {
    id: 'speaker',
    name: 'Speaker Audio',
    room: 'Ruang Tamu',
    energyFlow: 'Listrik -> Gerak (Getaran Membran) -> Bunyi',
    keyComponent: 'Magnet Permanen Neodymium & Kumparan Suara (Voice Coil)',
    shortDesc:
      'Sinyal listrik membuat kumparan suara tarik-menarik dengan magnet permanen, menggetarkan membran kerucut hingga memancarkan gelombang bunyi.',
    xrayDetails: [
      'Magnet permanen kuat (kutub Utara-Selatan) terpasang di belakang membran.',
      'Kumparan suara (voice coil) bergerak maju-mundur mengikuti arus listrik.',
      'Getaran cepat membran menekan udara menjadi gelombang bunyi yang terdengar.',
    ],
    camera: { position: [1.1, 2.7, 5.8], target: [3.2, 1.5, 1.9] },
  },
};

export const VOICEOVER_AUDIO = {
  s01: '/assets/aistudio/01_c9e64cbe.wav',
  s02: '/assets/aistudio/02_f355732a.wav',
  s03: '/assets/aistudio/03_d89b5af1.wav',
  s04: '/assets/aistudio/04_5fa027d5.wav',
  s05: '/assets/aistudio/05_2b6aa4cc.wav',
  s06: '/assets/aistudio/06_abf33f23.wav',
  s07: '/assets/aistudio/07_fee03756.wav',
  s08: '/assets/aistudio/08_be727aee.wav',
  s09: '/assets/aistudio/09_2cfb192a.wav',
} as const;

export const INTERACTIVE_VOICEOVER_AUDIO = {
  // 10-18 (Navigasi Panel, Fokus PLTA 3D & Pintu Air Tertutup)
  panelPlta: '/assets/aistudio/10_20e0a8c3.wav',
  panelSmartHome: '/assets/aistudio/11_875ec846.wav',
  panelQuiz: '/assets/aistudio/12_d2b21135.wav',
  pltaOverview: '/assets/aistudio/13_c20a20d9.wav',
  pltaDam: '/assets/aistudio/14_699ca43e.wav',
  pltaTurbine: '/assets/aistudio/15_a48b2e66.wav',
  pltaSutet: '/assets/aistudio/16_fcc16a75.wav',
  pltaVillage: '/assets/aistudio/17_2ee991ce.wav',
  damClosed: '/assets/aistudio/18_e0c9fe4f.wav',
  // 19-30 (Pintu Air Terbuka, Rumah Pintar X-Ray, Karakter Budi & Kuis)
  damFullOpen: '/assets/aistudio/19_1d58a9ff.wav',
  smartHomeAllRooms: '/assets/aistudio/20_11f1de18.wav',
  xrayKulkas: '/assets/aistudio/21_ad101ef4.wav',
  xrayBlender: '/assets/aistudio/22_3ac0681d.wav',
  xrayKipas: '/assets/aistudio/23_fb66e55d.wav',
  xraySpeaker: '/assets/aistudio/24_8f6a88fc.wav',
  xrayOff: '/assets/aistudio/25_3e4c2cf7.wav',
  boyPickUp: '/assets/aistudio/26_fe431dfe.wav',
  boyTurnOn: '/assets/aistudio/27_362c6672.wav',
  boyTurnOff: '/assets/aistudio/28_d504dbe8.wav',
  quizCorrect: '/assets/aistudio/29_85f5bbc4.wav',
  quizWrong: '/assets/aistudio/30_e6f1681b.wav',
} as const;

/**
 * Full 9-step synchronized guided tour across Scene 1 (PLTA 3D) -> Scene 2 (Rumah Pintar 3D)
 * driven directly by the user's recorded voiceover WAV tracks and mid-clip choreography cues.
 */
export const FULL_TOUR_STEPS: TourStep[] = [
  {
    id: 'vo-step-1',
    scene: 'plta',
    title: '01. Pembukaan & Energi Potensial di Bendungan',
    subtitle: 'Waduk menampung air di tempat tinggi',
    narration:
      'Halo, para penjelajah sains! Pernahkah kamu bertanya, dari mana datangnya listrik yang menyalakan lampu di rumah kita setiap malam? Yuk, kita lihat langsung di miniatur Pembangkit Listrik Tenaga Air—atau PLTA—3D ini! Air yang ditampung tinggi di dalam waduk menyimpan energi potensial gravitasi yang sangat besar.',
    audioUrl: VOICEOVER_AUDIO.s01,
    durationSec: 23,
    camera: PLTA_CAMERAS.overview,
    damOpenTarget: 20,
    midCues: [
      {
        atSec: 13.5,
        camera: PLTA_CAMERAS.dam,
        damOpenTarget: 40,
        subtitle: 'Air di waduk menyimpan energi potensial gravitasi',
      },
    ],
  },
  {
    id: 'vo-step-2',
    scene: 'plta',
    title: '02. Membuka Pintu Air & Putaran Turbin',
    subtitle: 'Energi potensial berubah menjadi energi gerak (kinetik)',
    narration:
      'Sekarang, saat kita membuka pintu air bendungan, air meluncur deras melewati pipa pesat menuju rumah pembangkit. Di sinilah perubahan energi pertama terjadi: energi potensial air berubah menjadi energi gerak yang kuat untuk memutar bilah-bilah turbin!',
    audioUrl: VOICEOVER_AUDIO.s02,
    durationSec: 20,
    camera: PLTA_CAMERAS.dam,
    damOpenTarget: 85,
    midCues: [
      {
        atSec: 5.2,
        camera: PLTA_CAMERAS.turbine,
        damOpenTarget: 90,
        subtitle: 'Air meluncur di pipa pesat dan memutar bilah turbin',
      },
    ],
  },
  {
    id: 'vo-step-3',
    scene: 'plta',
    title: '03. Generator & Induksi Elektromagnetik',
    subtitle: 'Energi gerak diubah menjadi energi listrik',
    narration:
      'Turbin yang berputar terhubung langsung ke generator. Di dalam generator, interaksi antara magnet dan kumparan tembaga yang berputar mengubah energi gerak menjadi energi listrik! Setelah itu, gardu trafo menaikkan tegangannya agar siap dikirim jauh.',
    audioUrl: VOICEOVER_AUDIO.s03,
    durationSec: 16,
    camera: { position: [-1.4, 4.6, 9.0], target: [-4.2, 2.3, 1.0] },
    damOpenTarget: 95,
  },
  {
    id: 'vo-step-4',
    scene: 'plta',
    title: '04. Aliran Cahaya Energi di Menara SUTET',
    subtitle: 'Transmisi tegangan ekstra tinggi menuju permukiman',
    narration:
      'Lihat aliran cahaya yang merambat cepat di atas kabel tinggi itu! Itulah energi listrik yang mengalir melewati menara-menara SUTET—Saluran Udara Tegangan Ekstra Tinggi—menembus perbukitan menuju desa dan kota.',
    audioUrl: VOICEOVER_AUDIO.s04,
    durationSec: 16,
    camera: PLTA_CAMERAS.sutet,
    damOpenTarget: 100,
  },
  {
    id: 'vo-step-5',
    scene: 'plta',
    title: '05. Lampu Rumah Menyala & Menuju Rumah Pintar',
    subtitle: 'Energi listrik dimanfaatkan menjadi cahaya di rumah',
    narration:
      'Begitu tiba di permukiman dan tegangannya disesuaikan, listrik pun masuk ke rumah-rumah dan menyalakan lampu yang hangat! Nah, sekarang yuk kita masuk ke dalam rumah dan menjadi Detektif Teknologi di Rumah Pintar 3D!',
    audioUrl: VOICEOVER_AUDIO.s05,
    durationSec: 16,
    camera: PLTA_CAMERAS.village,
    damOpenTarget: 100,
  },
  {
    id: 'vo-step-6',
    scene: 'smarthome',
    title: '06. Diorama Rumah Pintar & Pemindai X-Ray',
    subtitle: 'Detektif Teknologi di Dapur & Ruang Tamu',
    narration:
      'Selamat datang di Rumah Pintar! Di dapur dan ruang tamu ini, energi listrik dari PLTA berubah menjadi beragam manfaat luar biasa. Dengan mode X-Ray tembus pandang, kita bisa mengintip rahasia magnet dan motor listrik di dalam benda sehari-hari!',
    audioUrl: VOICEOVER_AUDIO.s06,
    durationSec: 18,
    camera: SMARTHOME_OVERVIEW_CAMERA,
    applianceFocus: null,
    enableXray: false,
  },
  {
    id: 'vo-step-7',
    scene: 'smarthome',
    title: '07. X-Ray Kulkas & Blender (Dapur)',
    subtitle: 'Kulkas: Motor Kompresor & Pendingin',
    narration:
      'Pertama, di dalam kulkas, motor listrik memutar kompresor untuk memompa zat pendingin—memindahkan panas dari makanan agar tetap segar. Di sebelahnya, blender memiliki magnet permanen dan kumparan tembaga yang memutar pisau dengan sangat cepat, mengubah energi listrik menjadi energi gerak dan bunyi.',
    audioUrl: VOICEOVER_AUDIO.s07,
    durationSec: 22,
    camera: APPLIANCE_SPECS.kulkas.camera,
    applianceFocus: 'kulkas',
    enableXray: true,
    midCues: [
      {
        atSec: 9.8,
        camera: APPLIANCE_SPECS.blender.camera,
        applianceFocus: 'blender',
        enableXray: true,
        subtitle: 'Blender: Magnet Permanen & Kumparan Motor Cepat',
      },
    ],
  },
  {
    id: 'vo-step-8',
    scene: 'smarthome',
    title: '08. X-Ray Kipas Angin & Speaker (Ruang Tamu)',
    subtitle: 'Kipas Angin: Motor Listrik -> Energi Gerak Angin',
    narration:
      'Sekarang kita lihat ruang tamu! Di kepala kipas angin, motor listrik memutar baling-baling sehingga tercipta angin sejuk—perubahan energi listrik menjadi energi gerak. Sementara di dalam speaker, kumparan suara bergetar maju-mundur bersama magnet permanen, menggetarkan membran hingga memancarkan gelombang bunyi yang merdu!',
    audioUrl: VOICEOVER_AUDIO.s08,
    durationSec: 26,
    camera: APPLIANCE_SPECS.kipas.camera,
    applianceFocus: 'kipas',
    enableXray: true,
    midCues: [
      {
        atSec: 14.0,
        camera: APPLIANCE_SPECS.speaker.camera,
        applianceFocus: 'speaker',
        enableXray: true,
        subtitle: 'Speaker: Magnet Permanen, Kumparan Suara & Gelombang Bunyi',
      },
    ],
  },
  {
    id: 'vo-step-9',
    scene: 'smarthome',
    title: '09. Penutup & Uji Pemahaman Kuis Energi',
    subtitle: 'Eksplorasi bebas 360° dan ikuti Kuis Interaktif',
    narration:
      'Hebat sekali! Sekarang giliranmu: putar model 3D-nya, geser pintu air PLTA, klik benda-benda di Rumah Pintar, lalu uji pemahamanmu di Kuis Energi Interaktif. Selamat belajar dan bereksperimen!',
    audioUrl: VOICEOVER_AUDIO.s09,
    durationSec: 17,
    camera: SMARTHOME_OVERVIEW_CAMERA,
    applianceFocus: null,
    enableXray: false,
  },
];

export const SMARTHOME_TOUR_START_INDEX = 5;

export const QUIZ_QUESTIONS: QuizQuestion[] = [
  {
    id: 'q-plta-1',
    scene: 'plta',
    topicTag: 'Asal Energi Listrik · PLTA',
    relatedTarget: 'plta',
    question:
      'Urutan perubahan energi yang tepat pada Pembangkit Listrik Tenaga Air (PLTA) hingga menyalakan lampu rumah adalah...',
    options: [
      'Energi gerak air -> Energi potensial -> Energi panas -> Energi cahaya',
      'Energi potensial air -> Energi gerak turbin -> Energi listrik -> Energi cahaya',
      'Energi listrik -> Energi gerak air -> Energi magnet -> Energi cahaya',
      'Energi cahaya -> Energi listrik -> Energi gerak turbin -> Energi potensial',
    ],
    correctIndex: 1,
    explanation:
      'Air yang ditampung tinggi di waduk memiliki energi potensial. Saat pintu air dibuka, air mengalir (energi gerak) memutar turbin dan generator menjadi energi listrik, lalu menyalakan lampu (energi cahaya).',
  },
  {
    id: 'q-plta-2',
    scene: 'plta',
    topicTag: 'Komponen PLTA · Generator',
    relatedTarget: 'plta',
    question:
      'Bagian pada PLTA yang berfungsi mengubah energi gerak putaran turbin menjadi energi listrik melalui magnet dan kumparan tembaga adalah...',
    options: ['Pintu air (Sluice Gate)', 'Menara SUTET', 'Generator', 'Pipa pesat (Penstock)'],
    correctIndex: 2,
    explanation:
      'Generator bekerja dengan prinsip induksi elektromagnetik: putaran turbin memutar rotor di dalam medan magnet dan kumparan tembaga sehingga menghasilkan arus listrik.',
  },
  {
    id: 'q-plta-3',
    scene: 'plta',
    topicTag: 'Transmisi Listrik · SUTET',
    relatedTarget: 'plta',
    question:
      'Apa yang terjadi jika pintu air bendungan PLTA dibuka semakin lebar menggunakan slider?',
    options: [
      'Putaran turbin melambat dan lampu rumah meredup',
      'Debit air meningkat, turbin berputar lebih cepat, dan daya listrik yang dihasilkan bertambah besar',
      'Menara SUTET berhenti mengalirkan listrik',
      'Air di waduk berubah langsung menjadi cahaya tanpa melewati generator',
    ],
    correctIndex: 1,
    explanation:
      'Semakin lebar pintu air dibuka, semakin besar debit dan dorongan air yang menghantam bilah turbin, sehingga RPM turbin dan daya listrik (MW) dari generator meningkat.',
  },
  {
    id: 'q-plta-4',
    scene: 'plta',
    topicTag: 'Jaringan Transmisi · SUTET',
    relatedTarget: 'plta',
    question:
      'Mengapa energi listrik dari PLTA dialirkan melalui menara SUTET (Saluran Udara Tegangan Ekstra Tinggi) sebelum sampai ke desa?',
    options: [
      'Agar listrik bisa menempuh jarak jauh dari pembangkit ke permukiman dengan lebih efisien',
      'Untuk mendinginkan air sungai di bawah bendungan',
      'Agar kabel bisa disentuh langsung oleh warga di jalan',
      'Untuk mengubah energi listrik kembali menjadi energi air',
    ],
    correctIndex: 0,
    explanation:
      'Menara SUTET menyalurkan listrik bertegangan tinggi agar kehilangan energi (rugi daya) di sepanjang kabel jarak jauh sangat kecil sebelum diturunkan tegangannya untuk rumah warga.',
  },
  {
    id: 'q-sh-kulkas',
    scene: 'smarthome',
    topicTag: 'Detektif Teknologi · Kulkas',
    relatedTarget: 'kulkas',
    question:
      'Pada mode X-Ray Kulkas, komponen utama di bagian bawah yang ditenagai motor listrik untuk memompa zat pendingin adalah...',
    options: ['Bilah baling-baling angin', 'Kompresor', 'Membran kerucut speaker', 'Pisau penghalus'],
    correctIndex: 1,
    explanation:
      'Motor listrik di dalam kompresor kulkas memompa fluida pendingin melewati pipa evaporator (menyerap panas dari makanan) dan pipa kondensor (melepas panas keluar).',
  },
  {
    id: 'q-sh-blender',
    scene: 'smarthome',
    topicTag: 'Detektif Teknologi · Blender',
    relatedTarget: 'blender',
    question:
      'Ketika blender dinyalakan untuk menghaluskan buah, perubahan energi utama yang terjadi adalah...',
    options: [
      'Energi gerak menjadi energi listrik',
      'Energi listrik menjadi energi gerak (putaran pisau) dan bunyi',
      'Energi bunyi menjadi energi panas',
      'Energi cahaya menjadi energi kimia',
    ],
    correctIndex: 1,
    explanation:
      'Di dalam blender, arus listrik mengalir ke kumparan motor di antara magnet permanen sehingga menghasilkan putaran cepat (energi gerak) pada bilah pisau disertai suara motor (energi bunyi).',
  },
  {
    id: 'q-sh-kipas',
    scene: 'smarthome',
    topicTag: 'Detektif Teknologi · Kipas Angin',
    relatedTarget: 'kipas',
    question:
      'Apa fungsi magnet dan kumparan tembaga (motor listrik) yang terlihat pada mode X-Ray di kepala kipas angin?',
    options: [
      'Mengubah energi listrik menjadi putaran poros baling-baling untuk menggerakkan udara',
      'Menghasilkan cahaya penerangan untuk ruang tamu',
      'Menyimpan air dingin di belakang kipas',
      'Menyerap gelombang suara dari televisi',
    ],
    correctIndex: 0,
    explanation:
      'Motor induksi pada kipas angin memanfaatkan interaksi medan magnet dan arus listrik pada kumparan untuk memutar rotor dan baling-baling secara terus-menerus.',
  },
  {
    id: 'q-sh-speaker',
    scene: 'smarthome',
    topicTag: 'Detektif Teknologi · Speaker',
    relatedTarget: 'speaker',
    question:
      'Bagaimana speaker mengubah energi listrik menjadi energi bunyi yang bisa kita dengar?',
    options: [
      'Air mengalir di dalam kotak speaker',
      'Kumparan suara berinteraksi dengan magnet permanen sehingga menggetarkan membran kerucut',
      'Lampu di dalam speaker memanaskan udara hingga bersuara',
      'Baling-baling kecil meniupkan angin ke telinga',
    ],
    correctIndex: 1,
    explanation:
      'Arus listrik audio membuat kumparan suara (voice coil) bergerak maju-mundur terhadap magnet permanen, sehingga membran speaker bergetar dan menciptakan gelombang bunyi di udara.',
  },
];

export const VOICEOVER_SCRIPT_SECTIONS: VoiceoverSegment[] = [
  {
    id: 'vo-1',
    sceneLabel: 'Scene 1: PLTA 3D',
    timeRange: 'Track 01',
    title: 'Pembukaan & Energi Potensial di Bendungan',
    cameraCue: 'Kamera menyorot bendungan PLTA 3D dari depan atas; pintu air mulai terbuka.',
    intonationNote: 'Ceria, hangat, penuh rasa ingin tahu.',
    script:
      'Halo, para penjelajah sains! Pernahkah kamu bertanya, dari mana datangnya listrik yang menyalakan lampu di rumah kita setiap malam? Yuk, kita lihat langsung di miniatur Pembangkit Listrik Tenaga Air—atau PLTA—3D ini! Air yang ditampung tinggi di dalam waduk menyimpan energi potensial gravitasi yang sangat besar.',
    audioUrl: VOICEOVER_AUDIO.s01,
  },
  {
    id: 'vo-2',
    sceneLabel: 'Scene 1: PLTA 3D',
    timeRange: 'Track 02',
    title: 'Membuka Pintu Air & Putaran Turbin',
    cameraCue: 'Slider digeser ke 85%. Kamera mendekat ke pipa pesat transparan dan bilah turbin yang berputar.',
    intonationNote: 'Antusias dan berenergi seiring air mengalir deras.',
    script:
      'Sekarang, saat kita membuka pintu air bendungan, air meluncur deras melewati pipa pesat menuju rumah pembangkit. Di sinilah perubahan energi pertama terjadi: energi potensial air berubah menjadi energi gerak yang kuat untuk memutar bilah-bilah turbin!',
    audioUrl: VOICEOVER_AUDIO.s02,
  },
  {
    id: 'vo-3',
    sceneLabel: 'Scene 1: PLTA 3D',
    timeRange: 'Track 03',
    title: 'Generator & Induksi Elektromagnetik',
    cameraCue: 'Kamera menyorot ruang powerhouse cutaway: poros turbin memutar rotor magnet di dalam kumparan tembaga.',
    intonationNote: 'Jelas dan menekankan kata kunci "generator" dan "energi listrik".',
    script:
      'Turbin yang berputar terhubung langsung ke generator. Di dalam generator, interaksi antara magnet dan kumparan tembaga yang berputar mengubah energi gerak menjadi energi listrik! Setelah itu, gardu trafo menaikkan tegangannya agar siap dikirim jauh.',
    audioUrl: VOICEOVER_AUDIO.s03,
  },
  {
    id: 'vo-4',
    sceneLabel: 'Scene 1: PLTA 3D',
    timeRange: 'Track 04',
    title: 'Perjalanan Cahaya Energi di Menara SUTET',
    cameraCue: 'Kamera mengikuti pulsa cahaya energi yang merambat cepat melintasi dua menara SUTET.',
    intonationNote: 'Dinamis, mengajak siswa mengikuti arah aliran cahaya.',
    script:
      'Lihat aliran cahaya yang merambat cepat di atas kabel tinggi itu! Itulah energi listrik yang mengalir melewati menara-menara SUTET—Saluran Udara Tegangan Ekstra Tinggi—menembus perbukitan menuju desa dan kota.',
    audioUrl: VOICEOVER_AUDIO.s04,
  },
  {
    id: 'vo-5',
    sceneLabel: 'Scene 1: PLTA 3D',
    timeRange: 'Track 05',
    title: 'Listrik Tiba di Rumah & Transisi ke Scene 2',
    cameraCue: 'Kamera mengarah ke desa 3D; lampu rumah menyala hangat lalu beralih otomatis ke Rumah Pintar 3D.',
    intonationNote: 'Hangat dan mengajak siswa melanjutkan petualangan.',
    script:
      'Begitu tiba di permukiman dan tegangannya disesuaikan, listrik pun masuk ke rumah-rumah dan menyalakan lampu yang hangat! Nah, sekarang yuk kita masuk ke dalam rumah dan menjadi Detektif Teknologi di Rumah Pintar 3D!',
    audioUrl: VOICEOVER_AUDIO.s05,
  },
  {
    id: 'vo-6',
    sceneLabel: 'Scene 2: Rumah Pintar 3D',
    timeRange: 'Track 06',
    title: 'Pengenalan Diorama & Pemindai X-Ray',
    cameraCue: 'Kamera memperlihatkan diorama Dapur dan Ruang Tamu 3D secara utuh.',
    intonationNote: 'Penuh semangat detektif, mengajak mengamati benda di sekitar.',
    script:
      'Selamat datang di Rumah Pintar! Di dapur dan ruang tamu ini, energi listrik dari PLTA berubah menjadi beragam manfaat luar biasa. Dengan mode X-Ray tembus pandang, kita bisa mengintip rahasia magnet dan motor listrik di dalam benda sehari-hari!',
    audioUrl: VOICEOVER_AUDIO.s06,
  },
  {
    id: 'vo-7',
    sceneLabel: 'Scene 2: Rumah Pintar 3D',
    timeRange: 'Track 07',
    title: 'Inspeksi X-Ray Kulkas & Blender (Dapur)',
    cameraCue: 'Fokus Kulkas X-Ray (0–10 dtk), lalu kamera otomatis bergeser ke Blender X-Ray (10 dtk–selesai).',
    intonationNote: 'Informatif dengan jeda singkat antara Kulkas dan Blender.',
    script:
      'Pertama, di dalam kulkas, motor listrik memutar kompresor untuk memompa zat pendingin—memindahkan panas dari makanan agar tetap segar. Di sebelahnya, blender memiliki magnet permanen dan kumparan tembaga yang memutar pisau dengan sangat cepat, mengubah energi listrik menjadi energi gerak dan bunyi.',
    audioUrl: VOICEOVER_AUDIO.s07,
  },
  {
    id: 'vo-8',
    sceneLabel: 'Scene 2: Rumah Pintar 3D',
    timeRange: 'Track 08',
    title: 'Inspeksi X-Ray Kipas Angin & Speaker (Ruang Tamu)',
    cameraCue: 'Fokus Kipas Angin X-Ray (0–14 dtk), lalu otomatis bergeser ke Speaker X-Ray (14 dtk–selesai).',
    intonationNote: 'Ekspresif, menonjolkan perbedaan energi gerak angin dan energi bunyi.',
    script:
      'Sekarang kita lihat ruang tamu! Di kepala kipas angin, motor listrik memutar baling-baling sehingga tercipta angin sejuk—perubahan energi listrik menjadi energi gerak. Sementara di dalam speaker, kumparan suara bergetar maju-mundur bersama magnet permanen, menggetarkan membran hingga memancarkan gelombang bunyi yang merdu!',
    audioUrl: VOICEOVER_AUDIO.s08,
  },
  {
    id: 'vo-9',
    sceneLabel: 'Penutup & Kuis',
    timeRange: 'Track 09',
    title: 'Ajakan Eksplorasi Mandiri & Kuis Interaktif',
    cameraCue: 'Kamera kembali ke tampilan luas. Tombol Kuis Interaktif siap diklik.',
    intonationNote: 'Ramah, menyemangati siswa untuk mencoba sendiri.',
    script:
      'Hebat sekali! Sekarang giliranmu: putar model 3D-nya, geser pintu air PLTA, klik benda-benda di Rumah Pintar, lalu uji pemahamanmu di Kuis Energi Interaktif. Selamat belajar dan bereksperimen!',
    audioUrl: VOICEOVER_AUDIO.s09,
  },
  {
    id: 'vo-10',
    sceneLabel: 'Interaksi Panel Atas',
    timeRange: 'Track 10',
    title: 'Masuk Scene PLTA 3D',
    cameraCue: 'Diputar saat siswa menekan tab PLTA 3D di panel atas.',
    intonationNote: 'Ceria dan mengundang eksplorasi.',
    script:
      'Kita masuk ke Pembangkit Listrik Tenaga Air 3D! Geser pintu airnya dan lihat bagaimana air menghasilkan listrik.',
    audioUrl: INTERACTIVE_VOICEOVER_AUDIO.panelPlta,
  },
  {
    id: 'vo-11',
    sceneLabel: 'Interaksi Panel Atas',
    timeRange: 'Track 11',
    title: 'Masuk Scene Rumah Pintar 3D',
    cameraCue: 'Diputar saat siswa menekan tab Rumah Pintar 3D di panel atas.',
    intonationNote: 'Antusias mengajak inspeksi X-Ray dan interaksi Budi.',
    script:
      'Selamat datang di Rumah Pintar 3D! Klik benda di dapur atau ruang tamu untuk mode X-Ray, atau seret Budi untuk menyalakan alatnya.',
    audioUrl: INTERACTIVE_VOICEOVER_AUDIO.panelSmartHome,
  },
  {
    id: 'vo-12',
    sceneLabel: 'Interaksi Panel Atas',
    timeRange: 'Track 12',
    title: 'Membuka Kuis Energi',
    cameraCue: 'Diputar saat siswa menekan tombol Kuis.',
    intonationNote: 'Semangat dan memotivasi.',
    script:
      'Waktunya kuis energi! Ayo uji seberapa paham kamu tentang asal listrik dan perubahan energi.',
    audioUrl: INTERACTIVE_VOICEOVER_AUDIO.panelQuiz,
  },
  {
    id: 'vo-13',
    sceneLabel: 'Interaksi PLTA 3D',
    timeRange: 'Track 13',
    title: 'Fokus Semua Jalur PLTA',
    cameraCue: 'Diputar saat siswa menekan tombol Semua pada panel PLTA.',
    intonationNote: 'Informatif menjelaskan urutan sistem.',
    script:
      'Ini dia jalur lengkap PLTA, mulai dari bendungan waduk, turbin, menara SUTET, sampai desa.',
    audioUrl: INTERACTIVE_VOICEOVER_AUDIO.pltaOverview,
  },
  {
    id: 'vo-14',
    sceneLabel: 'Interaksi PLTA 3D',
    timeRange: 'Track 14',
    title: 'Fokus Bendungan 3D',
    cameraCue: 'Diputar saat siswa menekan tombol Bendungan atau mengklik bendungan 3D.',
    intonationNote: 'Jelas menekankan energi potensial gravitasi.',
    script:
      'Ini bendungan PLTA. Air yang ditampung tinggi di waduk menyimpan energi potensial gravitasi yang besar.',
    audioUrl: INTERACTIVE_VOICEOVER_AUDIO.pltaDam,
  },
  {
    id: 'vo-15',
    sceneLabel: 'Interaksi PLTA 3D',
    timeRange: 'Track 15',
    title: 'Fokus Turbin & Generator 3D',
    cameraCue: 'Diputar saat siswa menekan tombol Turbin & Generator atau mengklik rumah pembangkit 3D.',
    intonationNote: 'Jelas menjelaskan perubahan gerak menjadi listrik.',
    script:
      'Di dalam rumah pembangkit ini, aliran air memutar turbin, lalu generator mengubah energi gerak menjadi energi listrik.',
    audioUrl: INTERACTIVE_VOICEOVER_AUDIO.pltaTurbine,
  },
  {
    id: 'vo-16',
    sceneLabel: 'Interaksi PLTA 3D',
    timeRange: 'Track 16',
    title: 'Fokus Menara SUTET 3D',
    cameraCue: 'Diputar saat siswa menekan tombol Menara SUTET atau mengklik menara 3D.',
    intonationNote: 'Lugas menjelaskan transmisi tegangan tinggi.',
    script:
      'Menara SUTET menyalurkan energi listrik bertegangan tinggi melewati kabel panjang menuju desa.',
    audioUrl: INTERACTIVE_VOICEOVER_AUDIO.pltaSutet,
  },
  {
    id: 'vo-17',
    sceneLabel: 'Interaksi PLTA 3D',
    timeRange: 'Track 17',
    title: 'Fokus Desa 3D',
    cameraCue: 'Diputar saat siswa menekan tombol Desa 3D atau mengklik rumah-rumah 3D.',
    intonationNote: 'Hangat dan apresiatif.',
    script:
      'Energi listrik akhirnya sampai di desa! Perhatikan lampu rumah-rumah yang menyala terang saat listrik mengalir.',
    audioUrl: INTERACTIVE_VOICEOVER_AUDIO.pltaVillage,
  },
  {
    id: 'vo-18',
    sceneLabel: 'Interaksi PLTA 3D',
    timeRange: 'Track 18',
    title: 'Pintu Air Tertutup (0%)',
    cameraCue: 'Diputar saat siswa menggeser slider pintu air hingga tertutup.',
    intonationNote: 'Tenang menjelaskan sebab-akibat.',
    script:
      'Pintu air tertutup. Aliran air berhenti, turbin diam, dan listrik ke desa pun padam.',
    audioUrl: INTERACTIVE_VOICEOVER_AUDIO.damClosed,
  },
  {
    id: 'vo-19',
    sceneLabel: 'Interaksi PLTA 3D',
    timeRange: 'Track 19',
    title: 'Pintu Air Terbuka Deras (75%–100%)',
    cameraCue: 'Diputar saat siswa menggeser slider pintu air hingga deras.',
    intonationNote: 'Bersemangat mengikuti aliran energi.',
    script:
      'Pintu air terbuka lebar! Air mengalir deras memutar turbin dan menyalakan seluruh lampu di desa.',
    audioUrl: INTERACTIVE_VOICEOVER_AUDIO.damFullOpen,
  },
  {
    id: 'vo-20',
    sceneLabel: 'Interaksi Rumah Pintar 3D',
    timeRange: 'Track 20',
    title: 'Tampilan Semua Ruangan',
    cameraCue: 'Diputar saat siswa menekan tombol Semua Ruangan.',
    intonationNote: 'Ramah mengajak memilih benda.',
    script:
      'Ini tampilan seluruh dapur dan ruang tamu. Pilih benda elektronik untuk melihat isi X-Ray-nya.',
    audioUrl: INTERACTIVE_VOICEOVER_AUDIO.smartHomeAllRooms,
  },
  {
    id: 'vo-21',
    sceneLabel: 'Interaksi Rumah Pintar 3D',
    timeRange: 'Track 21',
    title: 'Inspeksi X-Ray Kulkas',
    cameraCue: 'Diputar saat siswa mengklik Kulkas 3D atau tombol Kulkas Pintar.',
    intonationNote: 'Jelas dan edukatif.',
    script:
      'X-Ray Kulkas aktif! Motor kompresor memompa pendingin untuk memindahkan panas agar makanan tetap segar.',
    audioUrl: INTERACTIVE_VOICEOVER_AUDIO.xrayKulkas,
  },
  {
    id: 'vo-22',
    sceneLabel: 'Interaksi Rumah Pintar 3D',
    timeRange: 'Track 22',
    title: 'Inspeksi X-Ray Blender',
    cameraCue: 'Diputar saat siswa mengklik Blender 3D atau tombol Blender Dapur.',
    intonationNote: 'Jelas dan dinamis.',
    script:
      'X-Ray Blender aktif! Magnet dan kumparan tembaga mengubah energi listrik menjadi gerak putar pisau yang kencang.',
    audioUrl: INTERACTIVE_VOICEOVER_AUDIO.xrayBlender,
  },
  {
    id: 'vo-23',
    sceneLabel: 'Interaksi Rumah Pintar 3D',
    timeRange: 'Track 23',
    title: 'Inspeksi X-Ray Kipas Angin',
    cameraCue: 'Diputar saat siswa mengklik Kipas Angin 3D atau tombol Kipas Angin Berdiri.',
    intonationNote: 'Segar dan ramah.',
    script:
      'X-Ray Kipas Angin aktif! Motor listrik mengubah energi listrik menjadi putaran baling-baling yang menghasilkan angin sejuk.',
    audioUrl: INTERACTIVE_VOICEOVER_AUDIO.xrayKipas,
  },
  {
    id: 'vo-24',
    sceneLabel: 'Interaksi Rumah Pintar 3D',
    timeRange: 'Track 24',
    title: 'Inspeksi X-Ray Speaker',
    cameraCue: 'Diputar saat siswa mengklik Speaker 3D atau tombol Speaker Audio.',
    intonationNote: 'Ekspresif menonjolkan bunyi.',
    script:
      'X-Ray Speaker aktif! Magnet permanen dan kumparan suara menggetarkan membran hingga menghasilkan gelombang bunyi.',
    audioUrl: INTERACTIVE_VOICEOVER_AUDIO.xraySpeaker,
  },
  {
    id: 'vo-25',
    sceneLabel: 'Interaksi Rumah Pintar 3D',
    timeRange: 'Track 25',
    title: 'Mode X-Ray Dimatikan',
    cameraCue: 'Diputar saat siswa menonaktifkan mode X-Ray.',
    intonationNote: 'Ringkas dan jelas.',
    script: 'Mode X-Ray dimatikan, kembali ke tampilan normal.',
    audioUrl: INTERACTIVE_VOICEOVER_AUDIO.xrayOff,
  },
  {
    id: 'vo-26',
    sceneLabel: 'Interaksi Karakter Budi',
    timeRange: 'Track 26',
    title: 'Budi Diangkat / Diseret',
    cameraCue: 'Diputar saat siswa mulai menyeret karakter 3D Budi.',
    intonationNote: 'Ceria dan interaktif.',
    script: 'Ayo geser Budi ke alat elektronik untuk menyalakan atau mematikannya!',
    audioUrl: INTERACTIVE_VOICEOVER_AUDIO.boyPickUp,
  },
  {
    id: 'vo-27',
    sceneLabel: 'Interaksi Karakter Budi',
    timeRange: 'Track 27',
    title: 'Alat Dinyalakan (ON)',
    cameraCue: 'Diputar saat Budi atau tombol menyalakan alat elektronik.',
    intonationNote: 'Positif dan semangat.',
    script: 'Alat dinyalakan! Perhatikan motor dan perubahan energinya mulai bekerja.',
    audioUrl: INTERACTIVE_VOICEOVER_AUDIO.boyTurnOn,
  },
  {
    id: 'vo-28',
    sceneLabel: 'Interaksi Karakter Budi',
    timeRange: 'Track 28',
    title: 'Alat Dimatikan (OFF)',
    cameraCue: 'Diputar saat Budi atau tombol mematikan alat elektronik.',
    intonationNote: 'Tenang dan mengingatkan hemat energi.',
    script: 'Alat dimatikan. Bagus, mematikan alat yang tidak dipakai membantu menghemat listrik!',
    audioUrl: INTERACTIVE_VOICEOVER_AUDIO.boyTurnOff,
  },
  {
    id: 'vo-29',
    sceneLabel: 'Interaksi Kuis',
    timeRange: 'Track 29',
    title: 'Jawaban Kuis Benar',
    cameraCue: 'Diputar saat siswa memilih jawaban benar pada kuis.',
    intonationNote: 'Gembira dan memberi pujian.',
    script: 'Hebat! Jawabanmu benar sekali!',
    audioUrl: INTERACTIVE_VOICEOVER_AUDIO.quizCorrect,
  },
  {
    id: 'vo-30',
    sceneLabel: 'Interaksi Kuis',
    timeRange: 'Track 30',
    title: 'Jawaban Kuis Kurang Tepat',
    cameraCue: 'Diputar saat siswa memilih jawaban kurang tepat pada kuis.',
    intonationNote: 'Ramah dan menyemangati.',
    script: 'Belum tepat, yuk baca penjelasannya lalu coba lagi!',
    audioUrl: INTERACTIVE_VOICEOVER_AUDIO.quizWrong,
  },
];

export function formatVoiceoverPlainText(): string {
  const header = [
    '====================================================================',
    'NASKAH VOICEOVER: LAB ENERGI 3D (PLTA & RUMAH PINTAR DETEKTIF TEKNOLOGI)',
    'Bahasa: Indonesia (30 Track Audio Terpasang Lengkap)',
    '====================================================================',
    '',
  ].join('\n');

  const body = VOICEOVER_SCRIPT_SECTIONS.map(
    (seg, idx) =>
      `[${idx + 1}] ${seg.sceneLabel} | ${seg.timeRange} — ${seg.title}\n` +
      `Aksi Kamera : ${seg.cameraCue}\n` +
      `Intonasi    : ${seg.intonationNote}\n` +
      `Naskah      :\n"${seg.script}"\n`
  ).join('\n--------------------------------------------------------------------\n\n');

  return `${header}${body}`;
}
