// src/js/core/math_engine.js
// Canonical trigonometry syllabus, study content, procedural question generators,
// answer validator, and error classifier shared by Mathgic (index.html) and the
// plain non-gamified control study site (study.html).

(function (root) {
  const CONFIG = {
    GENERATOR_VERSION: '1.0',
    NUM_TOL_ABS: 0.05,
    NUM_TOL_REL: 0.005,
    RAD_COEF_TOL_ABS: 0.02,
    RAD_COEF_TOL_REL: 0.005,
    SET_TOL_ABS: 0.011,
  };

  let _qSeq = 0;

  function _getRngObj(opts) {
    if (opts && opts.rng && typeof opts.rng.next === 'function') return opts.rng;
    if (typeof MathgicPRNG !== 'undefined' && MathgicPRNG.game) return MathgicPRNG.game();
    return null;
  }

  function _rng(opts) {
    const g = _getRngObj(opts);
    return g ? g.next() : Math.random();
  }

  function _captureSeed(opts) {
    const g = _getRngObj(opts);
    if (g && typeof g.getState === 'function') return g.getState();
    return null;
  }

  const R = (a, b, opts) => a + Math.floor(_rng(opts) * (b - a + 1));
  const P = (arr, opts) => arr[R(0, arr.length - 1, opts)];
  const r2 = (x) => Math.round(x * 100) / 100;
  const rd = (d) => (d * Math.PI) / 180;
  const dg = (r) => (r * 180) / Math.PI;

  const num = (s) => {
    s = String(s)
      .toLowerCase()
      .replace(/,/g, '.')
      .replace(/−/g, '-')
      .replace(/[()]/g, '')
      .replace(/°|\s+/g, '')
      .replace(/sqrt\(?([\d.]+)\)?/g, '√$1')
      .replace(/pi/g, 'π');
    const v = (t) => {
      if (!t) return NaN;
      const piCount = (t.match(/π/g) || []).length;
      if (piCount > 1) return NaN;
      const piMult = piCount === 1 ? Math.PI : 1;
      const r = t.replace(/\*?π\*?/g, '');
      if (piCount === 1 && (r === '' || r === '-')) return (r === '-' ? -1 : 1) * Math.PI;
      if (r.startsWith('√')) return Math.sqrt(parseFloat(r.slice(1))) * piMult;
      const m = /^(-?[\d.]*)√([\d.]+)$/.exec(r);
      if (m)
        return (
          (m[1] === '' ? 1 : m[1] === '-' ? -1 : parseFloat(m[1])) *
          Math.sqrt(parseFloat(m[2])) *
          piMult
        );
      if (!/^-?(\d+\.?\d*|\.\d+)$/.test(r)) return NaN;
      return parseFloat(r) * piMult;
    };
    if (s.includes('/')) {
      const pts = s.split('/');
      if (pts.length !== 2) return NaN;
      return v(pts[0]) / v(pts[1]);
    }
    return v(s);
  };

  /* ---------- SVG Diagrams ---------- */
  function tri(o) {
    const [A, B, C] = o.r
      ? [
          [20, 140],
          [200, 140],
          [200, 20],
        ]
      : [
          [20, 140],
          [210, 140],
          [110, 20],
        ];
    const l = (p, q, t, dx, dy) =>
      `<text x="${(p[0] + q[0]) / 2 + dx}" y="${(p[1] + q[1]) / 2 + dy}" fill="#140d07" font-size="14" font-weight="800">${t || ''}</text>`;
    const a = o.a || [];
    return `<svg width="250" height="170" viewBox="0 0 250 170"><polygon points="${A} ${B} ${C}" fill="rgba(30,66,112,0.14)" stroke="#1e4270" stroke-width="2.4" />${o.r ? '<path d="M188 140v-12h12" fill="none" stroke="#1e4270" stroke-width="2" />' : ''}${l(A, B, o.s[0], -10, 18)}${l(B, C, o.s[1], 8, 0)}${l(A, C, o.s[2], -40, -4)}<text x="${A[0] + 22}" y="134" fill="#3f1f09" font-size="13.5" font-weight="800">${a[0] || ''}</text><text x="${B[0] - 52}" y="134" fill="#3f1f09" font-size="13.5" font-weight="800">${a[1] || ''}</text><text x="${C[0] - (o.r ? 50 : 22)}" y="${C[1] + (o.r ? 30 : 26)}" fill="#3f1f09" font-size="13.5" font-weight="800">${a[2] || ''}</text></svg>`;
  }

  const CUBE =
    '<svg width="170" height="130" viewBox="0 0 170 130"><g fill="none" stroke="#1e4270" stroke-width="2.2"><rect x="10" y="50" width="70" height="70" /><rect x="50" y="15" width="70" height="70" /><path d="M10 50L50 15M80 50L120 15M10 120L50 85M80 120L120 85M10 120L120 15" /></g><text x="0" y="128" fill="#140d07" font-size="13" font-weight="800">A</text><text x="84" y="128" fill="#140d07" font-size="13" font-weight="800">B</text><text x="124" y="88" fill="#140d07" font-size="13" font-weight="800">C</text><text x="38" y="96" fill="#140d07" font-size="13" font-weight="800">D</text><text x="0" y="50" fill="#140d07" font-size="13" font-weight="800">E</text><text x="84" y="50" fill="#140d07" font-size="13" font-weight="800">F</text><text x="124" y="14" fill="#140d07" font-size="13" font-weight="800">G</text><text x="38" y="12" fill="#140d07" font-size="13" font-weight="800">H</text></svg>';

  /* ---------- Curriculum & Study Data ---------- */
  const MODULES = [
    {
      index: 0,
      id: 'kelas_x',
      gradeLevel: 'X',
      title: 'Kelas X — Rasio Trigonometri, Pythagoras, Elevasi & Radian',
      shortTitle: 'Kelas X',
      summary:
        'Enam rasio trigonometri pada segitiga siku-siku, Teorema Pythagoras, aplikasi sudut elevasi, dan konversi dua arah derajat–radian.',
      generators: ['ratio', 'pyth', 'elev', 'rad'],
    },
    {
      index: 1,
      id: 'kelas_xi',
      gradeLevel: 'XI',
      title: 'Kelas XI — Lingkaran Satuan, Persamaan & Rumus Sinus',
      shortTitle: 'Kelas XI',
      summary:
        'Lingkaran satuan empat kuadran, himpunan penyelesaian persamaan sinus dan cosinus pada [0°, 360°], serta rumus jumlah dan ekspansi sinus.',
      generators: ['eq', 'sp'],
    },
    {
      index: 2,
      id: 'kelas_xii',
      gradeLevel: 'XII',
      title: 'Kelas XII — Aturan Sinus, Cosinus & Geometri Ruang 3D',
      shortTitle: 'Kelas XII',
      summary:
        'Aturan Sinus, Aturan Cosinus (SAS dan SSS), strategi pemilihan aturan segitiga, serta proyeksi sudut dan jarak pada bangun ruang.',
      generators: ['sine', 'cosr', 'rule', 'd3'],
    },
    {
      index: 3,
      id: 'campuran_1',
      gradeLevel: 'Campuran',
      title: 'Evaluasi Campuran I — Lintas Kelas X–XII (Menengah–Lanjut)',
      shortTitle: 'Campuran I',
      summary:
        'Latihan terpadu seluruh sepuluh jenis soal Kelas X sampai XII mulai tingkat menengah sampai lanjut (minimal tingkat 3).',
      generators: ['ratio', 'pyth', 'elev', 'rad', 'eq', 'sp', 'sine', 'cosr', 'rule', 'd3'],
    },
    {
      index: 4,
      id: 'campuran_2',
      gradeLevel: 'Campuran',
      title: 'Evaluasi Campuran II — Lintas Kelas X–XII (Lanjut)',
      shortTitle: 'Campuran II',
      summary:
        'Latihan terpadu tingkat lanjut mencakup sepuluh jenis soal lintas jenjang, data pengecoh, dan langkah perantara.',
      generators: ['ratio', 'pyth', 'elev', 'rad', 'eq', 'sp', 'sine', 'cosr', 'rule', 'd3'],
    },
  ];

  const TOPIC_META = {
    ratio: {
      topic: 'Rasio Trigonometri',
      gradeLevel: 'X',
      targetMisconception: 'wrong_triangle_side_ratio',
      label: 'Enam Rasio Trigonometri',
    },
    pyth: {
      topic: 'Teorema Pythagoras',
      gradeLevel: 'X',
      targetMisconception: 'pythagoras_side_formula_error',
      label: 'Teorema Pythagoras & Keliling',
    },
    elev: {
      topic: 'Sudut Elevasi',
      gradeLevel: 'X',
      targetMisconception: 'elevation_tan_or_eye_height_error',
      label: 'Aplikasi Sudut Elevasi',
    },
    rad: {
      topic: 'Konversi Radian-Derajat',
      gradeLevel: 'X',
      targetMisconception: 'deg_rad_unit_confusion',
      label: 'Konversi Derajat ↔ Radian',
    },
    eq: {
      topic: 'Persamaan Trigonometri',
      gradeLevel: 'XI',
      targetMisconception: 'quadrant_root_omission',
      label: 'Persamaan sin x = k & cos x = k',
    },
    sp: {
      topic: 'Jumlah & Ekspansi Sinus',
      gradeLevel: 'XI',
      targetMisconception: 'sin_sum_linearity_confusion',
      label: 'Rumus sin A + sin B & sin(A+B)',
    },
    sine: {
      topic: 'Aturan Sinus',
      gradeLevel: 'XII',
      targetMisconception: 'sine_rule_angle_pairing_error',
      label: 'Aturan Sinus',
    },
    cosr: {
      topic: 'Aturan Cosinus',
      gradeLevel: 'XII',
      targetMisconception: 'cosine_rule_order_or_sign_error',
      label: 'Aturan Cosinus (SAS & SSS)',
    },
    rule: {
      topic: 'Pemilihan Aturan Segitiga',
      gradeLevel: 'XII',
      targetMisconception: 'wrong_rule_selection',
      label: 'Memilih Aturan Sinus vs Cosinus',
    },
    d3: {
      topic: 'Geometri Ruang 3D',
      gradeLevel: 'XII',
      targetMisconception: 'space_projection_error',
      label: 'Trigonometri Bangun Ruang',
    },
    '3d': {
      topic: 'Geometri Ruang 3D',
      gradeLevel: 'XII',
      targetMisconception: 'space_projection_error',
      label: 'Trigonometri Bangun Ruang',
    },
  };

  // Canonical formula reference cards (identical to game Codex)
  const CS = [
    [
      {
        t: 'Rasio Trigonometri',
        b: 'sin=depan/miring, cos=samping/miring, tan=depan/samping. csc, sec, cot = kebalikan sin, cos, tan.',
      },
      {
        t: 'Pythagoras & Elevasi',
        b: 'a²+b²=c². Tinggi = jarak·tan(sudut elevasi) (+ tinggi mata).',
      },
      { t: 'Radian ↔ Derajat', b: '180° = π rad. Derajat→radian ×π/180; radian→derajat ×180/π.' },
    ],
    [
      { t: 'sin x = k', b: 'x=α atau 180°−α (+360°n). Periksa semua akar di [0°,360°].' },
      { t: 'cos x = k', b: 'x=α atau 360°−α.' },
      {
        t: 'Jumlah/Selisih',
        b: 'sin(A±B)=sinAcosB±cosAsinB; sinA+sinB=2 sin((A+B)/2) cos((A−B)/2).',
      },
    ],
    [
      { t: 'Aturan Sinus', b: 'a/sinA=b/sinB=c/sinC. Dipakai bila ada pasangan sisi-sudut.' },
      { t: 'Aturan Cosinus', b: 'a²=b²+c²−2bc cosA; cosA=(b²+c²−a²)/2bc. Dipakai untuk SAS/SSS.' },
      {
        t: 'Jarak Ruang',
        b: 'Proyeksikan ke bidang → segitiga siku-siku. Jarak tegak lurus = L·sinθ.',
      },
    ],
    [
      {
        t: 'Bundel Tantangan I',
        b: 'Gabungan: rasio, Pythagoras, radian, akar persamaan, aturan sinus/cosinus. Selesaikan langkah demi langkah.',
      },
    ],
    [
      {
        t: 'Bundel Tantangan II',
        b: 'Soal campuran tersulit: pilih aturan dulu, hitung sisi/sudut, lalu periksa semua akar.',
      },
    ],
  ];

  const CS_Y = [
    ['ratio', 'pyth elev', 'rad'],
    ['eq', 'eq', 'sp'],
    ['sine', 'cosr', '3d d3'],
    ['bundle1'],
    ['bundle2'],
  ];

  // Expanded structured study notes directly reflecting syllabus.md (for study.html)
  const SYLLABUS_NOTES = [
    [
      {
        heading: '1. Perubahan Panjang Sisi terhadap Sudut Lancip',
        points: [
          'Pada segitiga siku-siku dengan sisi miring 10, panjang sisi depan = 10·sin θ dan sisi samping = 10·cos θ.',
          'Saat θ berubah dari 5° sampai 90°, nilai sin θ meningkat dari mendekati 0 menuju 1, sedangkan cos θ menurun menuju 0.',
          'Saat θ = 30° dan sisi miring = 10, sisi depan bernilai 5.',
        ],
      },
      {
        heading: '2. Enam Rasio Trigonometri dan Batas Nilainya',
        formula:
          'sin θ = depan/miring, cos θ = samping/miring, tan θ = depan/samping | csc θ = miring/depan, sec θ = miring/samping, cot θ = samping/depan',
        points: [
          'Batas nilai fungsi utama: −1 ≤ sin θ ≤ 1 dan −1 ≤ cos θ ≤ 1.',
          'Contoh segitiga tripel (3, 4, 5) dengan depan = 3, samping = 4, miring = 5 menghasilkan tan θ = 3/4.',
          'Tripel Pythagoras yang sering diuji: (3, 4, 5), (5, 12, 13), (8, 15, 17), dan (7, 24, 25).',
        ],
      },
      {
        heading: '3. Teorema Pythagoras',
        formula: 'a² + b² = c²   →   c = √(a² + b²),   b = √(c² − a²)',
        points: [
          'Digunakan untuk mencari sisi miring, sisi samping yang disembunyikan, atau keliling segitiga (a + b + c).',
          'Contoh: sisi siku-siku 6 dan 8 memiliki sisi miring c = √(36 + 64) = 10.',
        ],
      },
      {
        heading: '4. Sudut Elevasi untuk Mengukur Ketinggian',
        formula: 'Tinggi = jarak datar × tan(sudut elevasi) + tinggi mata pengamat',
        points: [
          'Jika pengamat memiliki tinggi mata e di atas tanah, jumlahkan e ke hasil jarak × tan(sudut).',
          'Abaikan data pengecoh yang tidak berhubungan dengan segitiga pengamatan (misalnya tinggi benda lain).',
        ],
      },
      {
        heading: '5. Konversi Derajat dan Radian',
        formula: '180° = π rad   |   derajat → radian: × (π / 180)   |   radian → derajat: × (180 / π)',
        points: [
          'Sudut standar: 30° = π/6, 45° = π/4, 60° = π/3, 90° = π/2, 120° = 2π/3, 135° = 3π/4, 150° = 5π/6.',
          'Jawaban radian dapat ditulis sebagai kelipatan π (mis. π/2), koefisien pecahan (1/2), atau desimal (1.57).',
        ],
      },
    ],
    [
      {
        heading: '1. Lingkaran Satuan dan Tanda Fungsi di Empat Kuadran',
        formula: 'x = cos θ,   y = sin θ,   sin²θ + cos²θ = 1',
        points: [
          'Kuadran I (0°–90°): Semua fungsi positif (+).',
          'Kuadran II (90°–180°): Hanya sin positif (+); cos dan tan negatif (−). Contoh: cos(120°) = −1/2.',
          'Kuadran III (180°–270°): Hanya tan positif (+); sin dan cos negatif (−).',
          'Kuadran IV (270°–360°): Hanya cos positif (+); sin dan tan negatif (−).',
        ],
      },
      {
        heading: '2. Akar Persamaan Sinus dan Cosinus pada [0°, 360°]',
        formula: 'sin x = k → x = α atau 180° − α (+360°n)   |   cos x = k → x = α atau 360° − α (+360°n)',
        points: [
          'Periksa seluruh akar yang berada pada rentang [0°, 360°], lalu tulis dipisahkan koma.',
          'Untuk bentuk linear a·sin x + b = c atau a·cos x + b = c, sederhanakan dulu ke sin x = k atau cos x = k.',
          'Contoh: sin x = 1/2 memiliki akar 30°, 150°. cos x = 1/2 memiliki akar 60°, 300°.',
        ],
      },
      {
        heading: '3. Rumus Jumlah dan Ekspansi Sinus',
        formula: 'sin(A ± B) = sin A cos B ± cos A sin B   |   sin A + sin B = 2 sin((A+B)/2) cos((A−B)/2)',
        points: [
          'Bedakan sin(A + B) dari sin A + sin B; keduanya tidak sama secara umum.',
          'Pada tingkat lanjut, perhatikan pengali konstanta f di depan ekspresi.',
        ],
      },
    ],
    [
      {
        heading: '1. Aturan Sinus pada Segitiga Sembarang',
        formula: 'a / sin A = b / sin B = c / sin C',
        points: [
          'Gunakan Aturan Sinus bila diketahui minimal satu pasangan sisi dan sudut di hadapannya (AAS / ASA / SSA).',
          'Jika sudut target disembunyikan, hitung lebih dahulu menggunakan jumlah sudut segitiga: A + B + C = 180°.',
        ],
      },
      {
        heading: '2. Aturan Cosinus (Kasus SAS dan SSS)',
        formula: 'a² = b² + c² − 2bc cos A   |   cos A = (b² + c² − a²) / (2bc)',
        points: [
          'Gunakan Aturan Cosinus bila diketahui dua sisi dan satu sudut apit (SAS) atau ketiga sisi segitiga (SSS).',
          'Hitung hasil kali 2bc cos A terlebih dahulu sebelum mengurangi dari b² + c².',
          'Saat A = 90°, cos 90° = 0 sehingga rumus menjadi Teorema Pythagoras a² = b² + c².',
        ],
      },
      {
        heading: '3. Strategi Memilih Aturan Segitiga',
        points: [
          'Diketahui sudut A, sudut B, sisi a (cari b) → Aturan Sinus.',
          'Diketahui sudut A, sudut C, sisi c (cari a) → Aturan Sinus.',
          'Diketahui sisi a, sisi b, sudut apit C (cari c) → Aturan Cosinus.',
          'Diketahui tiga sisi a, b, c (cari sudut A) → Aturan Cosinus.',
        ],
      },
      {
        heading: '4. Trigonometri Bangun Ruang (3D)',
        formula: 'Tinggi tangga: h = L · sin θ   |   Sudut diagonal ruang kubus: tan θ = s / (s√2) = 1/√2 ≈ 35,26°',
        points: [
          'Proyeksikan garis miring ke bidang alas untuk membentuk segitiga siku-siku.',
          'Pada kubus ABCD.EFGH berusuk s, diagonal bidang alas AC = s√2 dan rusuk tegak CG = s, sehingga θ = arctan(1/√2) ≈ 35,26°.',
        ],
      },
    ],
    [
      {
        heading: 'Strategi Evaluasi Campuran I (Lintas Kelas X–XII)',
        points: [
          'Mencakup seluruh 10 tipe soal dari Kelas X, XI, dan XII pada tingkat kesulitan menengah sampai lanjut (minimal Tingkat 3).',
          'Langkah kerja terpadu: (1) identifikasi rumus/aturan yang cocok, (2) cari unsur perantara seperti sisi hilang atau sudut pelurus 180° − A − C, (3) periksa semua akar pada interval.',
          'Format jawaban numerik mendukung desimal (2 angka di belakang koma), pecahan (mis. 3/4), akar (√3/2), atau kelipatan π (π/2).',
        ],
      },
    ],
    [
      {
        heading: 'Strategi Evaluasi Campuran II (Tingkat Lanjut)',
        points: [
          'Mencakup seluruh 10 tipe soal lintas kelas pada tingkat lanjut dengan data pengecoh dan langkah majemuk.',
          'Gunakan catatan kesalahan untuk membedakan kesalahan hitung akhir dari kesalahan pemilihan rumus atau kuadran.',
        ],
      },
    ],
  ];

  // Canonical concept checks & interactive explorers (exact questions shared with game PZ)
  const PZ = [
    [
      {
        n: 'Penjaga Segitiga',
        plainTitle: 'Eksplorasi 1: Sisi Segitiga Siku-Siku',
        k: 'tri',
        s: '"Segitiga ini rusak. Bantu aku membacanya!"',
        t: 'Hipotenusa = 10. Geser θ dan amati sisi depan & samping.',
        q: [
          ['Saat θ=30°, sisi depan kira-kira…', '5', ['8,7', '10', '3']],
          [
            'Rasio sin θ adalah…',
            'depan/miring',
            ['samping/miring', 'depan/samping', 'miring/depan'],
          ],
        ],
      },
      {
        n: 'Pengamat Menara',
        plainTitle: 'Eksplorasi 2: Rasio Tangen & Pythagoras',
        k: 'tri',
        s: '"Dari menara ini aku mengukur bintang."',
        t: 'Perhatikan sisi miring, depan, samping saat θ berubah.',
        q: [
          ['Miring 5, depan 3, samping 4. tan θ = …', '3/4', ['4/3', '3/5', '4/5']],
          ['Sisi siku-siku 6 dan 8, sisi miring = …', '10', ['12', '14', '48']],
        ],
      },
      {
        n: 'Peri Radian',
        plainTitle: 'Eksplorasi 3: Konversi Derajat dan Radian',
        k: 'circle',
        s: '"Putar lingkaranku dan lihat π menari."',
        t: 'Putar sudut dan amati nilai koordinat dan radian (π rad).',
        q: [
          ['Sudut 90° sama dengan berapa radian? (koefisien π)', 'π/2', ['π', 'π/4', '2π']],
          ['Berapa derajat (°) sudut yang bernilai π/3 radian?', '60°', ['30°', '90°', '45°']],
        ],
      },
    ],
    [
      {
        n: 'Penyair Sinus',
        plainTitle: 'Eksplorasi 1: Nilai Sinus pada Lingkaran Satuan',
        k: 'circle',
        s: '"Tinggi titik adalah nilai sinus."',
        t: 'Putar titik; tinggi titik (vertikal) melambangkan sinus (sin θ).',
        q: [
          ['Pada lingkaran trigonometri, berapa nilai sin(30°)?', '1/2', ['√3/2', '1', '0']],
          [
            'Selain 30°, berapa sudut x pada rentang [0°,360°] yang juga memiliki nilai sin x = 1/2?',
            '150°',
            ['120°', '210°', '330°'],
          ],
        ],
      },
      {
        n: 'Penenun Cosinus',
        plainTitle: 'Eksplorasi 2: Nilai & Tanda Cosinus di Kuadran',
        k: 'circle',
        s: '"Garis mendatar adalah nilai cosinus."',
        t: 'Perhatikan tanda cos di tiap kuadran lingkaran.',
        q: [
          [
            'Akar lain cos x = 1/2 pada [0°,360°] selain 60° adalah…',
            '300°',
            ['120°', '240°', '330°'],
          ],
          [
            'Berapa nilai dari cos(120°)? (Perhatikan Kuadran II bertanda negatif)',
            '−1/2',
            ['1/2', '−√3/2', '√3/2'],
          ],
        ],
      },
      {
        n: 'Penjumlah Gema',
        plainTitle: 'Eksplorasi 3: Rumus Jumlah & Ekspansi Sinus',
        k: 'circle',
        s: '"Dua gema bertemu jadi satu."',
        t: 'Gunakan lingkaran dan rumus jumlah sinus.',
        q: [
          [
            'Pilih rumus identitas: sin A + sin B = …',
            '2 sin½(A+B) cos½(A−B)',
            ['2 cos½(A+B) sin½(A−B)', 'sinA·sinB', 'sin(A+B)'],
          ],
          [
            'Pilih rumus ekspansi sudut: sin(A+B) = …',
            'sinA cosB + cosA sinB',
            ['sinA sinB + cosA cosB', 'sinA cosB − cosA sinB', 'cosA cosB'],
          ],
        ],
      },
    ],
    [
      {
        n: 'Juru Sinus',
        plainTitle: 'Eksplorasi 1: Aturan Sinus',
        k: 'tri',
        s: '"Sisi dan sudut saling berpasangan."',
        t: 'Geser sudut dan lihat perbandingan sisi.',
        q: [
          ['Aturan sinus: a/sin A = …', 'b/sin B', ['b/cos B', 'sin B/b', 'c/cos C']],
          [
            'Diketahui sudut A, B dan sisi a. Aturan yang cocok?',
            'Aturan sinus',
            ['Aturan cosinus', 'Pythagoras', 'Tidak ada'],
          ],
        ],
      },
      {
        n: 'Juru Cosinus',
        plainTitle: 'Eksplorasi 2: Aturan Cosinus',
        k: 'tri',
        s: '"Bila dua sisi mengapit sudut, panggil cosinus."',
        t: 'Geser sudut dan amati sisi ketiga.',
        q: [
          [
            'Tiga sisi diketahui, cari sudut: pakai…',
            'Aturan cosinus',
            ['Aturan sinus', 'Hanya Pythagoras', 'Tidak bisa'],
          ],
          ['Bila A=90°, a² = …', 'b²+c²', ['b²−c²', '2bc', 'b+c']],
        ],
      },
      {
        n: 'Penjelajah Ruang',
        plainTitle: 'Eksplorasi 3: Proyeksi Jarak Ruang (Tangga)',
        k: 'circle',
        s: '"Tangga ini bersandar di dinding menara."',
        t: 'Anggap jari-jari sebagai tangga; tinggi = tinggi titik.',
        q: [
          ['Tangga L miring θ. Tinggi ujungnya…', 'L sin θ', ['L cos θ', 'L tan θ', 'L/sin θ']],
          ['Tangga 10 m, θ=30°. Tinggi?', '5 m', ['10 m', '8,7 m', '20 m']],
        ],
      },
    ],
  ];

  /* ---------- Question Generators (Exact 1:1 with Game) ---------- */
  const TR = [
    [3, 4, 5],
    [5, 12, 13],
    [8, 15, 17],
    [7, 24, 25],
  ];

  const KV = [
    [0.5, '1/2'],
    [-0.5, '-1/2'],
    [Math.SQRT1_2, '√2/2'],
    [-Math.SQRT1_2, '-√2/2'],
    [Math.sqrt(3) / 2, '√3/2'],
    [-Math.sqrt(3) / 2, '-√3/2'],
    [0, '0'],
    [1, '1'],
    [-1, '-1'],
  ];

  function _decorate(prob, genName, tier, seed, subtopic, params, targetMisconception) {
    _qSeq++;
    const meta = TOPIC_META[genName] || TOPIC_META[prob.y] || {
      topic: genName,
      gradeLevel: 'X',
      targetMisconception: 'general_trigonometry_error',
    };
    const expectedStr = Array.isArray(prob.ans) ? prob.ans.join(', ') : String(prob.ans);
    prob.questionId = `q_${genName}_t${tier}_${seed != null ? seed : 'r'}_${_qSeq}`;
    prob.questionTopic = meta.topic;
    prob.questionSubtopic = subtopic;
    prob.questionGradeLevel = meta.gradeLevel;
    prob.questionDifficulty = tier;
    prob.generatorName = genName;
    prob.generatorVersion = CONFIG.GENERATOR_VERSION;
    prob.generationSeed = seed;
    prob.questionParameters = params;
    prob.expectedAnswer = expectedStr;
    prob.targetMisconception = targetMisconception || meta.targetMisconception;
    return prob;
  }

  const G = {
    ratio: (t, opts) => {
      const seed = _captureSeed(opts);
      const [a, b, c] = P(TR, opts);
      const f = P(['sin', 'cos', 'tan', 'csc', 'sec', 'cot'], opts);
      const n = { sin: [a, c], cos: [b, c], tan: [a, b], csc: [c, a], sec: [c, b], cot: [b, a] }[f];
      const d = {
        sin: 'depan/miring',
        cos: 'samping/miring',
        tan: 'depan/samping',
        csc: 'miring/depan',
        sec: 'miring/samping',
        cot: 'samping/depan',
      }[f];
      if (t == 1) {
        return _decorate(
          {
            y: 'ratio',
            k: 'ch',
            o: ['sin', 'cos', 'tan', 'csc', 'sec', 'cot'],
            ans: f,
            svg: tri({ r: 1, s: [b, a, c], a: ['θ'] }),
            q: `Rasio apa yang sama dengan ${d} untuk sudut θ?`,
            x: `Definisi Rasio Trigonometri:\n${f} θ = ${d}.\nJawaban: ${f}.`,
          },
          'ratio',
          t,
          seed,
          'definisi_rasio',
          { a, b, c, func: f },
          'wrong_triangle_side_ratio',
        );
      }
      const h = t >= 3;
      const v = r2(n[0] / n[1]);
      return _decorate(
        {
          y: 'ratio',
          k: 'n',
          ans: v,
          svg: tri({ r: 1, s: [h ? '?' : b, a, c], a: ['θ'] }),
          q:
            `Hitung ${f} θ (2 desimal).` +
            (t >= 4 ? ` (Luas segitiga = ${(a * b) / 2}, tidak diperlukan.)` : ''),
          x: `Langkah Pengerjaan:\n${h ? `1. Sisi samping dicari dengan Pythagoras: b = √(${c}² − ${a}²) = √${c * c - a * a} = ${b}.\n` : ''}2. Tentukan rasio: ${f} θ = ${d} = ${n[0]}/${n[1]}.\n3. Hitung hasil desimal: ${n[0]} ÷ ${n[1]} = ${v}.`,
        },
        'ratio',
        t,
        seed,
        h ? 'hitung_rasio_samping_tersembunyi' : 'hitung_rasio_langsung',
        { a, b, c, func: f, hiddenAdjacent: h, hasDistractor: t >= 4 },
        h ? 'missing_pythagoras_before_ratio' : 'wrong_triangle_side_ratio',
      );
    },

    pyth: (t, opts) => {
      const seed = _captureSeed(opts);
      let [a, b, c] = P(TR, opts);
      if (t == 1) {
        return _decorate(
          {
            y: 'pyth',
            k: 'n',
            ans: c,
            svg: tri({ r: 1, s: [b, a, '?'] }),
            q: 'Hitung sisi miring.',
            x: `Teorema Pythagoras (a² + b² = c²):\n1. Kuadratkan sisi siku-siku: ${a}² + ${b}² = ${a * a} + ${b * b} = ${c * c}.\n2. Tarik akar kuadrat: c = √${c * c} = ${c}.`,
          },
          'pyth',
          t,
          seed,
          'sisi_miring_tripel',
          { a, b, c },
          'pythagoras_add_subtract_confusion',
        );
      }
      if (t == 2) {
        a = R(3, 8, opts);
        c = R(a + 2, 13, opts);
        b = r2(Math.sqrt(c * c - a * a));
        return _decorate(
          {
            y: 'pyth',
            k: 'n',
            ans: b,
            svg: tri({ r: 1, s: ['?', a, c] }),
            q: 'Hitung sisi samping (2 desimal).',
            x: `Teorema Pythagoras untuk sisi samping:\n1. b² = c² − a² = ${c}² − ${a}² = ${c * c} − ${a * a} = ${c * c - a * a}.\n2. Tarik akar: b = √${c * c - a * a} = ${b}.`,
          },
          'pyth',
          t,
          seed,
          'sisi_samping_non_tripel',
          { a, c, b },
          'pythagoras_add_instead_of_subtract',
        );
      }
      const k = R(2, 3, opts);
      [a, b, c] = [a * k, b * k, c * k];
      return _decorate(
        {
          y: 'pyth',
          k: 'n',
          ans: a + b + c,
          svg: tri({ r: 1, s: [b, a, '?'] }),
          q: 'Hitung keliling segitiga.' + (t > 3 ? ` (Luas = ${(a * b) / 2}, tidak diperlukan.)` : ''),
          x: `Langkah Pengerjaan:\n1. Sisi miring: c = √(${a}² + ${b}²) = √(${a * a} + ${b * b}) = ${c}.\n2. Keliling = a + b + c = ${a} + ${b} + ${c} = ${a + b + c}.`,
        },
        'pyth',
        t,
        seed,
        'keliling_segitiga_skala',
        { a, b, c, scale: k, hasDistractor: t > 3 },
        'stopped_at_hypotenuse_not_perimeter',
      );
    },

    elev: (t, opts) => {
      const seed = _captureSeed(opts);
      const al = t < 2 ? P([30, 45, 60], opts) : R(20, 55, opts);
      const d = R(1, 4, opts) * 10;
      const e = t >= 3 ? R(15, 18, opts) / 10 : 0;
      const h = r2(d * Math.tan(rd(al)) + e);
      return _decorate(
        {
          y: 'elev',
          k: 'n',
          ans: h,
          observerHeight: e,
          svg: tri({ r: 1, s: [d + ' m', 'h', ''], a: [al + '°'] }),
          q:
            `Dari jarak ${d} m, sudut elevasi puncak menara ${al}°${e ? ` (mata pengamat ${e} m dari tanah)` : ''}. Tinggi menara? (2 desimal)` +
            (t >= 4 ? ' Pohon di dekatnya setinggi 12 m.' : ''),
          x: `Konsep Sudut Elevasi:\n1. Tinggi segitiga = jarak × tan(sudut) = ${d} × tan(${al}°) ≈ ${d} × ${r2(Math.tan(rd(al)))} = ${r2(d * Math.tan(rd(al)))} m.\n${e ? `2. Tambah tinggi mata pengamat: ${r2(d * Math.tan(rd(al)))} + ${e} = ${h} m.` : `2. Tinggi menara = ${h} m.`}`,
        },
        'elev',
        t,
        seed,
        e ? 'elevasi_dengan_tinggi_mata' : 'elevasi_dasar',
        { distance: d, angleDeg: al, observerHeight: e, hasDistractor: t >= 4 },
        e ? 'omitted_observer_height' : 'wrong_ratio_for_elevation',
      );
    },

    rad: (t, opts) => {
      const seed = _captureSeed(opts);
      const q = P(
        [
          [1, 6],
          [1, 4],
          [1, 3],
          [1, 2],
          [2, 3],
          [3, 4],
          [5, 6],
          [3, 2],
          [5, 4],
          [7, 6],
          [4, 3],
        ],
        opts,
      );
      const dd = (q[0] * 180) / q[1];
      if (_rng(opts) < 0.5) {
        return _decorate(
          {
            y: 'rad',
            k: 'n',
            ans: dd,
            deg: dd,
            radVal: (q[0] * Math.PI) / q[1],
            q: `Ubah sudut ${q[0] == 1 ? '' : q[0]}π/${q[1]} radian ke satuan derajat.`,
            x: `Konversi Radian ke Derajat (1 rad = 180°/π):\n1. Kalikan sudut dengan 180°/π: (${q[0]}π/${q[1]}) × (180°/π).\n2. Sederhanakan: (${q[0]} × 180°) / ${q[1]} = ${q[0] * 180}/${q[1]} = ${dd}°.`,
          },
          'rad',
          t,
          seed,
          'radian_ke_derajat',
          { num: q[0], den: q[1], deg: dd },
          'deg_rad_unit_confusion',
        );
      }
      return _decorate(
        {
          y: 'rad',
          k: 'n',
          ans: r2((q[0] * Math.PI) / q[1]),
          exact: (q[0] * Math.PI) / q[1],
          coef: q[0] / q[1],
          deg: dd,
          q: `Ubah ${dd}° ke radian. Tulis dalam bentuk π (mis. π/2), koefisien pecahan, atau desimal.`,
          x: `Konversi Derajat ke Radian (1° = π/180 rad):\n1. Kalikan sudut dengan π/180: ${dd}° × (π/180).\n2. Sederhanakan: ${q[0] == 1 ? '' : q[0]}π/${q[1]} rad (≈ ${r2((q[0] * Math.PI) / q[1])} atau koefisien ${q[0]}/${q[1]}).`,
        },
        'rad',
        t,
        seed,
        'derajat_ke_radian',
        { num: q[0], den: q[1], deg: dd },
        'deg_rad_unit_confusion',
      );
    },

    eq: (t, opts) => {
      const seed = _captureSeed(opts);
      const f = P(['sin', 'cos'], opts);
      const pool = t >= 3 ? KV.filter((z) => [0, 0.5, -0.5, 1, -1].includes(z[0])) : KV;
      const z = P(pool, opts);
      const k = z[0];
      const al = dg(f == 'sin' ? Math.asin(k) : Math.acos(k));
      const cand = f == 'sin' ? [al, 180 - al] : [al, 360 - al];
      const S1 = new Set();
      cand.forEach((c) =>
        [-360, 0, 360].forEach((m) => {
          const v = r2(c + m);
          if (v >= 0 && v <= 360) S1.add(v);
        }),
      );
      const rt = [...S1].sort((a, b) => a - b);
      let eqStr = `${f} x = ${z[1]}`;
      let aCoef = 1;
      let bConst = 0;
      if (t >= 3) {
        aCoef = R(2, 3, opts);
        bConst = R(-2, 2, opts);
        eqStr = `${aCoef} ${f} x ${bConst >= 0 ? '+' : '−'} ${Math.abs(bConst)} = ${r2(aCoef * k + bConst)}`;
      }
      return _decorate(
        {
          y: 'eq',
          k: 'set',
          ans: rt,
          q: `Tentukan SEMUA x pada [0°,360°] yang memenuhi ${eqStr}. Tulis dipisah koma.`,
          x: `Penyelesaian Persamaan Trigonometri:\n${t >= 3 ? `1. Sederhanakan persamaan menjadi: ${f} x = ${z[1]}.\n` : ''}2. Tentukan sudut dasar: ${f}(α) = ${z[1]} -> α = ${r2(al)}°.\n3. Cari akar di kuadran yang bertanda sama:\n   ${f == 'sin' ? 'Kuadran I & II: x = α atau 180° − α' : 'Kuadran I & IV: x = α atau 360° − α'}.\n4. Himpunan penyelesaian: ${rt.join(', ')}°.`,
        },
        'eq',
        t,
        seed,
        t >= 3 ? 'persamaan_linear_trigonometri' : 'persamaan_dasar_kuadran',
        { func: f, kLabel: z[1], aCoef, bConst, roots: rt },
        'quadrant_root_omission',
      );
    },

    sp: (t, opts) => {
      const seed = _captureSeed(opts);
      const A = t < 2 ? P([75, 105, 45, 60], opts) : R(20, 80, opts);
      const B = t < 2 ? P([15, 45, 30], opts) : R(10, 60, opts);
      const m = _rng(opts) < 0.5;
      const f = t >= 3 ? R(2, 4, opts) : 1;
      const v = r2(f * (m ? Math.sin(rd(A)) + Math.sin(rd(B)) : Math.sin(rd(A + B))));
      return _decorate(
        {
          y: 'sp',
          k: 'n',
          ans: v,
          q: m
            ? `Hitung ${f > 1 ? f + '·(' : ''}sin ${A}° + sin ${B}°${f > 1 ? ')' : ''} (2 desimal).`
            : `Hitung ${f > 1 ? f + '·' : ''}sin(${A}°+${B}°) (2 desimal).`,
          x: `Langkah Pengerjaan:\n${m ? `1. Gunakan rumus jumlah: sin A + sin B = 2·sin((A+B)/2)·cos((A−B)/2).\n2. Substitusi: 2·sin(${A + B}/2°)·cos(${A - B}/2°) = 2·sin(${(A + B) / 2}°)·cos(${Math.abs(A - B) / 2}°).\n3. Hasil perhitungan: ${r2(Math.sin(rd(A)) + Math.sin(rd(B)))}${f > 1 ? ` × ${f} = ${v}` : ''}.` : `1. Gunakan rumus ekspansi: sin(A+B) = sin A cos B + cos A sin B.\n2. Substitusi sudut A=${A}°, B=${B}°.\n3. Hasil: sin(${A + B}°) = ${v}.`}`,
        },
        'sp',
        t,
        seed,
        m ? 'jumlah_dua_sinus' : 'ekspansi_sudut_majemuk',
        { A, B, isSumOfSines: m, factor: f },
        'sin_sum_linearity_confusion',
      );
    },

    sine: (t, opts) => {
      const seed = _captureSeed(opts);
      const A = t < 2 ? P([30, 45, 60], opts) : R(30, 70, opts);
      const B = t < 2 ? P([30, 45, 60, 90], opts) : R(30, 80, opts);
      const a = R(5, 20, opts);
      const b = r2((a * Math.sin(rd(B))) / Math.sin(rd(A)));
      const C = 180 - A - B;
      return _decorate(
        {
          y: 'sine',
          k: 'n',
          ans: b,
          svg: tri({
            s: ['c', 'a=' + a, 'b=?'],
            a: t >= 3 ? ['A=' + A + '°', 'B?', 'C=' + C + '°'] : ['A=' + A + '°', 'B=' + B + '°', 'C'],
          }),
          q:
            `Segitiga ABC: a=${a}, A=${A}°, ${t >= 3 ? `C=${C}°` : `B=${B}°`}. Hitung b (2 desimal).` +
            (t >= 4
              ? ` (Panjang c = ${r2((a * Math.sin(rd(C))) / Math.sin(rd(A)))} tidak diperlukan.)`
              : ''),
          x: `Langkah Aturan Sinus:\n${t >= 3 ? `1. Sudut total segitiga 180° -> B = 180° − ${A}° − ${C}° = ${B}°.\n` : ''}2. Rumus aturan sinus: b / sin B = a / sin A -> b = (a · sin B) / sin A.\n3. Substitusi angka: b = (${a} · sin ${B}°) / sin ${A}° = (${a} · ${r2(Math.sin(rd(B)))}) / ${r2(Math.sin(rd(A)))} = ${b}.`,
        },
        'sine',
        t,
        seed,
        t >= 3 ? 'aturan_sinus_sudut_pelurus' : 'aturan_sinus_langsung',
        { a, A, B, C, hiddenB: t >= 3, hasDistractor: t >= 4 },
        t >= 3 ? 'angle_sum_180_omission' : 'sine_rule_angle_pairing_error',
      );
    },

    cosr: (t, opts) => {
      const seed = _captureSeed(opts);
      if (_rng(opts) < 0.5) {
        const b = R(4, 12, opts);
        const c = R(4, 12, opts);
        const A = t < 2 ? P([60, 90, 120], opts) : R(30, 130, opts);
        const a = r2(Math.sqrt(b * b + c * c - 2 * b * c * Math.cos(rd(A))));
        return _decorate(
          {
            y: 'cosr',
            k: 'n',
            ans: a,
            svg: tri({ s: ['c=' + c, 'a=?', 'b=' + b], a: ['A=' + A + '°'] }),
            q: `Diketahui b=${b}, c=${c}, A=${A}°. Hitung a (2 desimal).`,
            x: `Langkah Aturan Cosinus (mencari sisi):\n1. Rumus: a² = b² + c² − 2bc · cos A.\n2. Substitusi: a² = ${b}² + ${c}² − 2(${b})(${c}) · cos(${A}°).\n3. Hitung: a² = ${b * b} + ${c * c} − ${2 * b * c} · (${r2(Math.cos(rd(A)))}) = ${r2(b * b + c * c - 2 * b * c * Math.cos(rd(A)))}.\n4. Tarik akar: a = √${r2(b * b + c * c - 2 * b * c * Math.cos(rd(A)))} = ${a}.`,
          },
          'cosr',
          t,
          seed,
          'aturan_cosinus_SAS_sisi',
          { b, c, A, variant: 'SAS' },
          'cosine_rule_order_or_sign_error',
        );
      }
      let a, b, c;
      do {
        a = R(5, 12, opts);
        b = R(5, 12, opts);
        c = R(5, 12, opts);
      } while (c >= a + b || a >= b + c || b >= a + c);
      const A = r2(dg(Math.acos((b * b + c * c - a * a) / (2 * b * c))));
      return _decorate(
        {
          y: 'cosr',
          k: 'n',
          ans: A,
          svg: tri({ s: ['c=' + c, 'a=' + a, 'b=' + b], a: ['A=?'] }),
          q: `Sisi a=${a}, b=${b}, c=${c}. Hitung sudut A dalam derajat (2 desimal).`,
          x: `Langkah Aturan Cosinus (mencari sudut):\n1. Rumus: cos A = (b² + c² − a²) / (2bc).\n2. Substitusi: cos A = (${b}² + ${c}² − ${a}²) / (2 · ${b} · ${c}) = (${b * b} + ${c * c} − ${a * a}) / ${2 * b * c} = ${b * b + c * c - a * a}/${2 * b * c} ≈ ${r2((b * b + c * c - a * a) / (2 * b * c))}.\n3. Hitung arc cos: A = arccos(${r2((b * b + c * c - a * a) / (2 * b * c))}) = ${A}°.`,
        },
        'cosr',
        t,
        seed,
        'aturan_cosinus_SSS_sudut',
        { a, b, c, variant: 'SSS' },
        'cosine_rule_order_or_sign_error',
      );
    },

    rule: (t, opts) => {
      const seed = _captureSeed(opts);
      const L = [
        ['sudut A, sudut B, sisi a; cari sisi b', 'sinus'],
        ['sisi a, sisi b, sudut C (apit); cari sisi c', 'cosinus'],
        ['tiga sisi a, b, c; cari sudut A', 'cosinus'],
        ['sudut A, sudut C, sisi c; cari sisi a', 'sinus'],
      ];
      const z = P(L, opts);
      return _decorate(
        {
          y: 'rule',
          k: 'ch',
          o: ['sinus', 'cosinus'],
          ans: z[1],
          q: `Diketahui ${z[0]}. Aturan apa yang dipakai?`,
          x: `Pedoman Pemilihan Aturan Segitiga:\n- Aturan Sinus: Digunakan saat ada pasangan sisi & sudut di hadapannya yang diketahui (AAS / ASA / SSA).\n- Aturan Cosinus: Digunakan saat diketahui 2 sisi & sudut apit (SAS) atau ketiga sisi (SSS).\nKasus ini: ${z[0]} -> Gunakan Aturan ${z[1].toUpperCase()}.`,
        },
        'rule',
        t,
        seed,
        'pemilihan_aturan_segitiga',
        { casePrompt: z[0], expectedRule: z[1] },
        'wrong_rule_selection',
      );
    },

    d3: (t, opts) => {
      const seed = _captureSeed(opts);
      if (_rng(opts) < 0.5) {
        const s = R(4, 12, opts);
        const v = r2(dg(Math.atan(1 / Math.SQRT2)));
        return _decorate(
          {
            y: '3d',
            k: 'n',
            ans: v,
            svg: CUBE,
            q: `Kubus ABCD.EFGH rusuk ${s} cm. Sudut antara diagonal ruang AG dan bidang alas ABCD (derajat, 2 desimal)?`,
            x: `Trigonometri Geometri Ruang Kubus:\n1. Proyeksi AG pada bidang alas ABCD adalah garis AC (diagonal bidang).\n2. Panjang AC = s√2 = ${s}√2 cm. Tinggi tegak CG = rusuk = ${s} cm.\n3. Pada segitiga siku-siku ACG, tan θ = CG / AC = ${s} / (${s}√2) = 1/√2 ≈ 0.71.\n4. θ = arctan(1/√2) ≈ ${v}°.`,
          },
          'd3',
          t,
          seed,
          'kubus_diagonal_ruang',
          { edge: s, variant: 'cube' },
          'space_projection_error',
        );
      }
      const L = R(4, 12, opts);
      const a = R(25, 65, opts);
      const v = r2(L * Math.sin(rd(a)));
      return _decorate(
        {
          y: '3d',
          k: 'n',
          ans: v,
          svg: tri({ r: 1, s: ['', 'h', 'L=' + L], a: [a + '°'] }),
          q: `Tangga ${L} m membentuk sudut ${a}° dengan lantai. Jarak tegak lurus ujung atas ke lantai (2 desimal)?`,
          x: `Langkah Perhitungan:\n1. Tangga sebagai sisi miring (L = ${L} m), sudut terhadap lantai = ${a}°.\n2. Tinggi ujung atas ke lantai adalah sisi depan sudut: sin(${a}°) = h / L.\n3. Maka h = L · sin(${a}°) = ${L} · sin(${a}°) ≈ ${L} · ${r2(Math.sin(rd(a)))} = ${v} m.`,
        },
        'd3',
        t,
        seed,
        'proyeksi_tangga',
        { length: L, angleDeg: a, variant: 'ladder' },
        'space_projection_error',
      );
    },
  };

  const GC = [
    ['ratio', 'pyth', 'elev', 'rad'],
    ['eq', 'sp'],
    ['sine', 'cosr', 'rule', 'd3'],
  ];

  function getPoolForModule(c, t) {
    let tt = t + 1;
    let pool;
    if (c > 2) {
      pool = [].concat(...GC);
      tt = Math.max(tt, 3);
    } else {
      pool = GC[c];
      if (tt == 5 && c > 0) pool = [].concat(...GC.slice(0, c + 1));
    }
    return { pool, tt };
  }

  function mk(c, t, opts) {
    const { pool, tt } = getPoolForModule(c, t);
    const chosen = opts && opts.generator && G[opts.generator] ? opts.generator : P(pool, opts);
    return G[chosen](tt, opts);
  }

  function mkE(c, t, ty, enemyOrder, opts) {
    const { pool, tt } = getPoolForModule(c, t);
    const order = enemyOrder || ['G', 'F', 'B', 'C'];
    const n = pool.length;
    const sl = Math.max(0, order.indexOf(ty));
    const sz = Math.max(1, Math.ceil(n / 2));
    const sub = Array.from({ length: sz }, (_, i) => pool[(sl + i) % n]);
    return G[P(sub, opts)](tt, opts);
  }

  function chk(v, p) {
    if (!p) return false;
    if (p.k == 'n') {
      const u = num(v);
      if (!isFinite(u)) return false;
      const target = p.exact != null ? p.exact : p.ans;
      if (Math.abs(u - target) <= Math.max(CONFIG.NUM_TOL_ABS, CONFIG.NUM_TOL_REL * Math.abs(target)))
        return true;
      if (
        p.y === 'rad' &&
        p.coef != null &&
        Math.abs(u - p.coef) <= Math.max(CONFIG.RAD_COEF_TOL_ABS, CONFIG.RAD_COEF_TOL_REL * Math.abs(p.coef))
      )
        return true;
      return false;
    }
    if (p.k == 'ch') return v == p.ans;
    if (p.k == 'set') {
      const a = String(v)
        .split(/[,;\s]+/)
        .filter(Boolean)
        .map(num)
        .map(r2)
        .sort((x, y) => x - y);
      return a.length == p.ans.length && a.every((x, i) => Math.abs(x - p.ans[i]) < CONFIG.SET_TOL_ABS);
    }
    const w = String(v).toLowerCase();
    return p.ans == 'cosinus' ? /cos/.test(w) : /sin/.test(w) && !/cos/.test(w);
  }

  // Classify the ACTUAL demonstrated student error separately from targetMisconception
  function classifyError(submitted, p) {
    if (!p || chk(submitted, p)) return null;
    const raw = submitted == null ? '' : String(submitted).trim();
    if (!raw) return 'empty_answer';

    if (p.k === 'ch') {
      if (p.y === 'ratio') {
        const recip = { sin: 'csc', csc: 'sin', cos: 'sec', sec: 'cos', tan: 'cot', cot: 'tan' };
        if (recip[p.ans] === raw) return 'reciprocal_ratio_confusion';
        return 'wrong_ratio_definition';
      }
      if (p.y === 'rule') return 'wrong_rule_selection';
      return 'wrong_choice';
    }

    if (p.k === 'set') {
      const parsed = raw
        .split(/[,;\s]+/)
        .filter(Boolean)
        .map(num)
        .filter((x) => isFinite(x))
        .map(r2);
      if (!parsed.length) return 'invalid_format';
      const expected = Array.isArray(p.ans) ? p.ans : [];
      const uniqueMatched = expected.filter((ex) =>
        parsed.some((val) => Math.abs(val - ex) < CONFIG.SET_TOL_ABS),
      );
      if (uniqueMatched.length > 0 && uniqueMatched.length < expected.length && parsed.length < expected.length) {
        return 'missing_quadrant_root';
      }
      if (parsed.length > expected.length && uniqueMatched.length === expected.length) {
        return 'extraneous_root';
      }
      return 'wrong_quadrant_or_root';
    }

    const u = num(raw);
    if (!isFinite(u)) return 'invalid_format';
    const target = p.exact != null ? p.exact : Number(p.ans);

    if (p.y === 'rad') {
      if (p.radVal != null && Math.abs(u - p.radVal) <= 0.1) return 'deg_rad_unit_confusion';
      if (p.deg != null && p.exact != null && Math.abs(u - p.deg) <= 1.0) return 'deg_rad_unit_confusion';
    }
    if (p.y === 'elev' && p.observerHeight > 0) {
      if (Math.abs(u - (target - p.observerHeight)) <= 0.12) return 'omitted_observer_height';
    }
    if (p.y === 'ratio' && target !== 0 && Math.abs(u - 1 / target) <= 0.08) {
      return 'inverted_ratio';
    }
    if (u * target < 0 && Math.abs(Math.abs(u) - Math.abs(target)) <= Math.max(0.15, 0.05 * Math.abs(target))) {
      return 'sign_error';
    }
    if (Math.abs(u - target) <= 1.0) {
      return 'arithmetic_or_rounding_error';
    }
    return 'conceptual_or_formula_error';
  }

  function getStepHint(p) {
    if (!p) return '';
    if (p.k === 'ch') return 'Langkah: Eliminasi pilihan yang tidak sesuai definisi atau informasi pada soal.';
    if (p.y === 'ratio') return 'Langkah 1: Tentukan posisi sisi depan, samping, dan miring relatif terhadap sudut θ.';
    if (p.y === 'pyth') return 'Langkah 1: Gunakan Teorema Pythagoras a² + b² = c² untuk sisi yang belum diketahui.';
    if (p.y === 'elev') return 'Langkah 1: Gunakan tan(sudut elevasi) = tinggi / jarak datar, lalu cek tinggi mata pengamat.';
    if (p.y === 'rad') return 'Langkah 1: Ingat 180° = π rad; kalikan dengan π/180 (ke radian) atau 180/π (ke derajat).';
    if (p.y === 'eq') return 'Langkah 1: Cari sudut dasar α di kuadran I, lalu periksa semua kuadran dengan tanda sama di [0°, 360°].';
    if (p.y === 'sp') return 'Langkah 1: Pilih rumus sin A + sin B atau sin(A+B) sesuai bentuk soal, lalu hitung bertahap.';
    if (p.y === 'sine') return 'Langkah 1: Pasangkan sisi dan sudut di hadapannya dengan a/sin A = b/sin B (cek jumlah sudut 180°).';
    if (p.y === 'cosr') return 'Langkah 1: Gunakan a² = b² + c² − 2bc cos A (SAS) atau cos A = (b² + c² − a²)/(2bc) (SSS).';
    return 'Langkah 1: Proyeksikan ke bidang datar untuk membentuk segitiga siku-siku, lalu gunakan rasio trigonometri.';
  }

  function renderInteractiveSvg(kind, thetaDeg, opts) {
    const t = Number(thetaDeg) || 0;
    const a = rd(t);
    const s = Math.sin(a);
    const co = Math.cos(a);
    const bg = (opts && opts.bg) || '#f8fafc';
    const border = (opts && opts.border) || '#cbd5e1';
    const ink = (opts && opts.ink) || '#0f172a';
    const accent = (opts && opts.accent) || '#1d4ed8';

    if (kind === 'tri') {
      const k = 15;
      const ox = 60;
      const oy = 155;
      const x = ox + 10 * k * co;
      const y = oy - 10 * k * s;
      const tanStr = Math.abs(co) < 1e-4 ? '∞ (tak hingga)' : r2(s / co);
      return `<svg width="100%" height="180" viewBox="0 0 360 180" style="display:block;margin:0 auto;max-width:360px;background:${bg};border:1px solid ${border};border-radius:6px">
        <line x1="25" y1="${oy}" x2="335" y2="${oy}" stroke="#94a3b8" stroke-width="1.5" stroke-dasharray="4 4" />
        <polyline points="${x - 12},${oy} ${x - 12},${oy - 12} ${x},${oy - 12}" fill="none" stroke="${ink}" stroke-width="1.5" />
        <polygon points="${ox},${oy} ${x},${oy} ${x},${y}" fill="rgba(29,78,216,0.10)" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round" />
        <path d="M ${ox + 24} ${oy} A 24 24 0 0 0 ${ox + 24 * Math.cos(a)} ${oy - 24 * Math.sin(a)}" fill="none" stroke="#b45309" stroke-width="2" />
        <text x="${ox + 32}" y="${oy - 6}" fill="#b45309" font-size="12" font-weight="700">θ=${t}°</text>
        <text x="${x + 8}" y="${(oy + y) / 2 + 4}" fill="${accent}" font-size="11" font-weight="700">depan (${r2(10 * s)})</text>
        <text x="${(ox + x) / 2}" y="${oy + 16}" fill="#15803d" font-size="11" font-weight="700" text-anchor="middle">samping (${r2(10 * co)})</text>
        <text x="${(ox + x) / 2 - 8}" y="${(oy + y) / 2 - 4}" fill="#b91c1c" font-size="11" font-weight="700" text-anchor="end">miring (10)</text>
      </svg>
      <div class="explorer-readout">
        <span>depan: <b>${r2(10 * s)}</b></span> ·
        <span>samping: <b>${r2(10 * co)}</b></span> ·
        <span>miring: <b>10</b></span><br>
        <span>sin θ = <b>${r2(s)}</b></span> ·
        <span>cos θ = <b>${r2(co)}</b></span> ·
        <span>tan θ = <b>${tanStr}</b></span>
      </div>`;
    }

    const cx = 180;
    const cy = 90;
    const r = 65;
    const px = cx + r * co;
    const py = cy - r * s;
    return `<svg width="100%" height="180" viewBox="0 0 360 180" style="display:block;margin:0 auto;max-width:360px;background:${bg};border:1px solid ${border};border-radius:6px">
      <line x1="75" y1="${cy}" x2="285" y2="${cy}" stroke="#94a3b8" stroke-width="1.5" />
      <line x1="${cx}" y1="12" x2="${cx}" y2="168" stroke="#94a3b8" stroke-width="1.5" />
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="rgba(29,78,216,0.05)" stroke="${ink}" stroke-width="2" />
      <line x1="${cx}" y1="${cy}" x2="${px}" y2="${cy}" stroke="#15803d" stroke-width="3" />
      <line x1="${px}" y1="${cy}" x2="${px}" y2="${py}" stroke="${accent}" stroke-width="2.5" stroke-dasharray="3 2" />
      <line x1="${cx}" y1="${cy}" x2="${px}" y2="${py}" stroke="#b91c1c" stroke-width="2.5" />
      <circle cx="${cx}" cy="${cy}" r="3.5" fill="${ink}" />
      <circle cx="${px}" cy="${py}" r="5.5" fill="#b45309" stroke="#fff" stroke-width="1.8" />
      <text x="${cx + 12}" y="${cy - 6}" fill="#b45309" font-size="12" font-weight="700">θ=${t}°</text>
    </svg>
    <div class="explorer-readout">
      <span>θ = <b>${t}°</b> (${r2(t / 180)}π rad)</span><br>
      <span>sin θ = <b>${r2(s)}</b></span> · <span>cos θ = <b>${r2(co)}</b></span>
    </div>`;
  }

  const MathgicEngine = {
    CONFIG,
    MODULES,
    TOPIC_META,
    CS,
    CS_Y,
    SYLLABUS_NOTES,
    PZ,
    TR,
    KV,
    GC,
    G,
    R,
    P,
    r2,
    rd,
    dg,
    num,
    tri,
    CUBE,
    getPoolForModule,
    mk,
    mkE,
    chk,
    classifyError,
    getStepHint,
    renderInteractiveSvg,
  };

  if (typeof window !== 'undefined') window.MathgicEngine = MathgicEngine;
  if (typeof globalThis !== 'undefined') globalThis.MathgicEngine = MathgicEngine;
  if (typeof module !== 'undefined' && module.exports) module.exports = MathgicEngine;
})(typeof globalThis !== 'undefined' ? globalThis : window);
