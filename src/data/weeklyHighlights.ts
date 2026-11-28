// ─────────────────────────────────────────────────────────────
// WEEKLY CURATED HIGHLIGHTS DATA & ROTATION ENGINE
// Anchor Date: Sunday, 20 September 2026 00:00:00
// Automatically rotates every week on Sunday midnight
// ─────────────────────────────────────────────────────────────

export interface ShowcaseMediaDef {
  id: number | string;
  tmdbId: number;
  type: 'movie' | 'tv';
  title: string;
  poster: string;
  backdrop: string;
  year: number;
  rating: number;
  genreEn: string;
  genreId: string;
  taglineEn?: string;
  taglineId?: string;
  synopsisEn: string;
  synopsisId: string;
  logoArt?: string;
}

export interface GenreCategory {
  id: string;
  name: string;
  nameId: string;
  items: ShowcaseMediaDef[];
}

export interface WeekScheduleInfo {
  index: number;
  weekNumber: number; // 1-based (Week 1 = Starting 20 Sep 2026)
  startDate: Date;
  endDate: Date;
  labelEn: string;
  labelId: string;
  badgeEn: string;
  badgeId: string;
}

// Fixed Anchor: Sunday, 20 September 2026 00:00:00 local time
export const ROTATION_ANCHOR_DATE = new Date(2026, 8, 20, 0, 0, 0); // Month is 0-indexed: 8 = September

// ─────────────────────────────────────────────────────────────
// WEEK 1: Starting Sunday, 20 September 2026
// Brand New Recommended Elite Films & Series
// ─────────────────────────────────────────────────────────────
const WEEK_1_GENRES: GenreCategory[] = [
  {
    id: 'drama',
    name: 'Drama',
    nameId: 'Drama',
    items: [
      {
        id: 'tv-76331',
        tmdbId: 76331,
        type: 'tv',
        title: 'Succession',
        poster: 'https://image.tmdb.org/t/p/w500/z0XiwdrCQ9yVIr4O0pxzaAYRxdW.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/d87JXX3DLkRJMfm5StCmmnmhHuX.jpg',
        year: 2018,
        rating: 8.6,
        genreEn: 'Drama, Corporate Satire',
        genreId: 'Drama, Dinasti & Intrik',
        synopsisEn: 'The Roy family is known for controlling the biggest media and entertainment company in the world. However, their world changes when their aging father steps down.',
        synopsisId: 'Perebutan kekuasaan kejam dan perang dingin antarsaudara di dinasti konglomerat media terbesar dunia keluarga Roy.',
      },
      {
        id: 'tv-136283',
        tmdbId: 136283,
        type: 'tv',
        title: 'The Bear',
        poster: 'https://image.tmdb.org/t/p/w500/uUM4LVlPgIrww07OoEKrGWlS1Ej.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/AjwoDj77HLlqcpwEGqsnvMXm5my.jpg',
        year: 2022,
        rating: 8.3,
        genreEn: 'Drama, Culinary Intensity',
        genreId: 'Drama, Kuliner Bertekanan Tinggi',
        synopsisEn: 'A young fine-dining chef comes home to Chicago to run his family Italian beef sandwich shop after a heartbreaking death.',
        synopsisId: 'Chef fine-dining muda kembali ke Chicago membenahi kedai sandwich keluarganya yang kacau di tengah duka dan ambisi membara.',
      },
      {
        id: 'tv-87108',
        tmdbId: 87108,
        type: 'tv',
        title: 'Chernobyl',
        poster: 'https://image.tmdb.org/t/p/w500/hlLXt2tOPT6RRnjiUmoxyG1LTFi.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/900tHlUYUkp7Ol04XFSoAaEIXcT.jpg',
        year: 2019,
        rating: 8.7,
        genreEn: 'History, Disaster Drama',
        genreId: 'Sejarah, Drama Bencana',
        synopsisEn: 'The true story of the 1986 nuclear disaster in Soviet Ukraine and the courageous responders who made unprecedented sacrifices to save Europe.',
        synopsisId: 'Kisah nyata kepahlawanan dan pengorbanan tak terhitung di balik ledakan reaktor nuklir terburuk dalam sejarah manusia.',
      },
      {
        id: 'tv-95396',
        tmdbId: 95396,
        type: 'tv',
        title: 'Severance',
        poster: 'https://image.tmdb.org/t/p/w500/pPHpeI2X1qEd1CS1SeyrdhZ4qnT.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/ixgFmf1X59PUZam2qbAfskx2gQr.jpg',
        year: 2022,
        rating: 8.4,
        genreEn: 'Sci-Fi Mystery, Psychological',
        genreId: 'Drama Misteri, Konspirasi Psikologis',
        synopsisEn: 'Office workers whose memories have been surgically divided between their work and personal lives discover a web of corporate conspiracies.',
        synopsisId: 'Prosedur pemisahan memori kerja dan kehidupan pribadi membuka konspirasi menyeramkan di kantor korporasi misterius Lumon.',
      },
      {
        id: 'tv-93812',
        tmdbId: 93812,
        type: 'tv',
        title: 'Slow Horses',
        poster: 'https://image.tmdb.org/t/p/w500/tpz9UQ3hUwYufNcKWVW00FCjWyc.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/2K84O2cr0jRH7ROeeHJ3zbTR8Uf.jpg',
        year: 2022,
        rating: 8.2,
        genreEn: 'Espionage, Dark Thriller',
        genreId: 'Spionase, Thriller Agen Rahasia',
        synopsisEn: 'A dysfunctional team of MI5 agents and their obnoxious boss navigate the espionage underworld to defend England from sinister forces.',
        synopsisId: 'Tim agen buangan MI5 pimpinan Jackson Lamb yang tak disangka memecahkan konspirasi ancaman keamanan nasional terbesar.',
      },
      {
        id: 'movie-872585',
        tmdbId: 872585,
        type: 'movie',
        title: 'Oppenheimer',
        poster: 'https://image.tmdb.org/t/p/w500/8Gxv8gSFCU0XGDykEGv7zR1n2ua.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/7CENyUim29IEsaJhUxIGymCRvPu.jpg',
        year: 2023,
        rating: 8.1,
        genreEn: 'Biopic, Historical Drama',
        genreId: 'Biopik, Sejarah & Drama Epik',
        synopsisEn: 'The story of American scientist J. Robert Oppenheimer and his role in the development of the atomic bomb during World War II.',
        synopsisId: 'Kisah epik J. Robert Oppenheimer memimpin Proyek Manhattan dan pergulatan moral terciptanya senjata pemusnah massal pertama.',
      },
    ],
  },
  {
    id: 'comedy',
    name: 'Comedy',
    nameId: 'Komedi',
    items: [
      {
        id: 'tv-2316',
        tmdbId: 2316,
        type: 'tv',
        title: 'The Office',
        poster: 'https://image.tmdb.org/t/p/w500/7DJKHzAi83BmQrWLrYYOqcoKfhR.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/mLyW3UTgi2lsMdtueYODcfAB9Ku.jpg',
        year: 2005,
        rating: 8.6,
        genreEn: 'Comedy, Mockumentary',
        genreId: 'Komedi, Mockumentary Ikonik',
        synopsisEn: 'The everyday work lives of office employees in the Scranton, Pennsylvania branch of the fictional Dunder Mifflin Paper Company.',
        synopsisId: 'Keseharian kocak nan canggung para karyawan kantor cabang Dunder Mifflin di Scranton dipimpin Michael Scott.',
      },
      {
        id: 'tv-135897',
        tmdbId: 135897,
        type: 'tv',
        title: 'Abbott Elementary',
        poster: 'https://image.tmdb.org/t/p/w500/bA15g6OLmhQ2HkURRaCztA2jwqI.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/A4WAgjXnuCHWdY5TYyLf2wvAIPD.jpg',
        year: 2021,
        rating: 8.1,
        genreEn: 'Comedy, Mockumentary',
        genreId: 'Komedi Sekolah, Cerdas & Hangat',
        synopsisEn: 'A group of dedicated, passionate teachers in a Philadelphia public school navigate the education system with heart and humor.',
        synopsisId: 'Perjuangan tawa dan haru para guru berdedikasi tinggi mengajar anak-anak di sekolah dasar negeri Philadelphia.',
      },
      {
        id: 'tv-74204',
        tmdbId: 74204,
        type: 'tv',
        title: 'Barry',
        poster: 'https://image.tmdb.org/t/p/w500/1Zio9w1tAd3r5Gu4d9AzTSx2hnT.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/uM6WJodeCyTp7h7NhE4rgd0RbRZ.jpg',
        year: 2018,
        rating: 8.1,
        genreEn: 'Dark Comedy, Crime Drama',
        genreId: 'Komedi Gelap, Drama Kriminal',
        synopsisEn: 'A depressed hitman from the Midwest travels to Los Angeles for a job and unexpectedly discovers his passion in community theatre.',
        synopsisId: 'Seorang pembunuh bayaran depresi menemukan gairah hidup baru di komunitas teater akting Los Angeles.',
      },
      {
        id: 'tv-124834',
        tmdbId: 124834,
        type: 'tv',
        title: 'Only Murders in the Building',
        poster: 'https://image.tmdb.org/t/p/w500/dQc0QbDiHjGmWxTfKtBgYtS4bj5.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/8cpXau1LjYMBjiaHUS75JmlgGsU.jpg',
        year: 2021,
        rating: 8.3,
        genreEn: 'Mystery Comedy, True Crime',
        genreId: 'Komedi Misteri, Detektif Apartemen',
        synopsisEn: 'Three strangers who share an obsession with true crime podcasts suddenly find themselves caught up in a real murder case.',
        synopsisId: 'Tiga tetangga eksentrik penggemar podcast kriminal bersatu memecahkan kasus pembunuhan misterius di apartemen mereka.',
      },
      {
        id: 'tv-48891',
        tmdbId: 48891,
        type: 'tv',
        title: 'Brooklyn Nine-Nine',
        poster: 'https://image.tmdb.org/t/p/w500/mpjlDzVjp7oyHUe2LaF9ltKe6f1.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/9AeiA1XtP5sel2tAf9LaGeUjhDb.jpg',
        year: 2013,
        rating: 8.2,
        genreEn: 'Comedy, Police Procedural',
        genreId: 'Komedi Detektif, Populer',
        synopsisEn: 'Brilliant but carefree NYPD detective Jake Peralta clashes with his strict new commanding officer, Captain Raymond Holt.',
        synopsisId: 'Aksi kocak detektif berbakat nan kekanak-kanakan Jake Peralta bersama rekan-rekan kepolisian distrik 99 Brooklyn.',
      },
      {
        id: 'movie-1175161',
        tmdbId: 1175161,
        type: 'movie',
        title: 'Agak Laen',
        poster: 'https://image.tmdb.org/t/p/w500/lUOwyPbDD9Agl3pHQVHGbZE0TvI.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/aMD179LsRq3oyFeAUSjij3dDtRX.jpg',
        year: 2024,
        rating: 8.0,
        genreEn: 'Comedy, Horror Mystery',
        genreId: 'Komedi Horor Indonesia Terlaris',
        synopsisEn: 'Four haunted house operators accidentally bury a dead politician inside their ride, turning it into a viral sensation.',
        synopsisId: 'Empat sekawan pengelola wahana rumah hantu pasar malam panik mengubur jenazah caleg yang mati mendadak demi kelangsungan wahana.',
      },
    ],
  },
  {
    id: 'action',
    name: 'Action & Adventure',
    nameId: 'Aksi & Petualangan',
    items: [
      {
        id: 'movie-361743',
        tmdbId: 361743,
        type: 'movie',
        title: 'Top Gun: Maverick',
        poster: 'https://image.tmdb.org/t/p/w500/n0YuM4f5lvGAP6MAW2kBIzugXnc.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/AaV1YIdWKnjAIAOe8UUKBFm327v.jpg',
        year: 2022,
        rating: 8.2,
        genreEn: 'Action, Aerial Combat',
        genreId: 'Aksi, Tempur Udara Spektakuler',
        synopsisEn: 'After thirty years, Maverick is still pushing the envelope as a top naval aviator, training a detachment of graduates for a dangerous mission.',
        synopsisId: 'Setelah 30 tahun, Pete "Maverick" Mitchell melatih generasi pilot muda terbaik untuk misi tempur udara paling berbahaya.',
      },
      {
        id: 'movie-569094',
        tmdbId: 569094,
        type: 'movie',
        title: 'Spider-Man: Across the Spider-Verse',
        poster: 'https://image.tmdb.org/t/p/w500/8Vt6mWEReuy4Of61Lnj5Xj704m8.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/kVd3a9YeLGkoeR50jGEXM6EqseS.jpg',
        year: 2023,
        rating: 8.4,
        genreEn: 'Action, Multiverse Animation',
        genreId: 'Aksi, Petualangan Animasi Multiverse',
        synopsisEn: 'Miles Morales catapults across the Multiverse, where he encounters a team of Spider-People charged with protecting its very existence.',
        synopsisId: 'Miles Morales melintasi dimensi Multiverse dan bersitegang dengan para pahlawan Spider-Society demi menyelamatkan orang tercinta.',
      },
      {
        id: 'movie-76341',
        tmdbId: 76341,
        type: 'movie',
        title: 'Mad Max: Fury Road',
        poster: 'https://image.tmdb.org/t/p/w500/ulcAi4dKpAjHwYGS08vNyx9H6I9.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/gqrnQA6Xppdl8vIb2eJc58VC1tW.jpg',
        year: 2015,
        rating: 7.6,
        genreEn: 'Action, Post-Apocalyptic Chase',
        genreId: 'Aksi, Kejar-kejaran Gurun Pasca-Kiamat',
        synopsisEn: 'In a post-apocalyptic wasteland, a woman rebels against a tyrannical ruler in search for her homeland with the aid of a drifter named Max.',
        synopsisId: 'Max Rockatansky dan Imperator Furiosa melarikan diri melintasi padang pasir tandus dari kejaran konvoi maut tirani Immortan Joe.',
      },
      {
        id: 'tv-108978',
        tmdbId: 108978,
        type: 'tv',
        title: 'Reacher',
        poster: 'https://image.tmdb.org/t/p/w500/f1VCQIG2iCyOookdgOzwtUpwWC0.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/pF0qkRsrHkdYadPWY9AMeFZfcwk.jpg',
        year: 2022,
        rating: 8.1,
        genreEn: 'Action, Crime Investigation',
        genreId: 'Aksi Keras, Detektif Militer',
        synopsisEn: 'Former military police investigator Jack Reacher is falsely arrested for murder in a rural Georgia town and must fight for the truth.',
        synopsisId: 'Mantan perwira polisi militer Jack Reacher mengungkap konspirasi pembunuhan mematikan dan sindikat korupsi berbahaya.',
      },
      {
        id: 'tv-76479',
        tmdbId: 76479,
        type: 'tv',
        title: 'The Boys',
        poster: 'https://image.tmdb.org/t/p/w500/in1R2dDc421JxsoRWaIIAqVI2KE.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/n6vVs6z8obNbExdD3QHTr4Utu1Z.jpg',
        year: 2019,
        rating: 8.4,
        genreEn: 'Action, Superhero Satire',
        genreId: 'Aksi Brutal, Satir Superhero',
        synopsisEn: 'A fun and irreverent take on what happens when superheroes abuse their superpowers rather than use them for good.',
        synopsisId: 'Perlawanan sengit manusia biasa melawan korporasi dan pahlawan super korup yang menyalahgunakan kekuatan mereka.',
      },
      {
        id: 'movie-575264',
        tmdbId: 575264,
        type: 'movie',
        title: 'Mission: Impossible - Dead Reckoning',
        poster: 'https://image.tmdb.org/t/p/w500/NNxYkU70HPurnNCSiCjYAmacwm.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/628Dep6AxEtDxjZoGP78TsOxYbK.jpg',
        year: 2023,
        rating: 7.6,
        genreEn: 'Action, Espionage Thriller',
        genreId: 'Aksi Spionase, Adrenalin Tinggi',
        synopsisEn: 'Ethan Hunt and his IMF team embark on their most dangerous mission yet: to track down a terrifying new weapon threatening humanity.',
        synopsisId: 'Ethan Hunt dan tim IMF berpacu melawan waktu melacak kunci kecerdasan buatan rogue berbahaya di seluruh penjuru dunia.',
      },
    ],
  },
  {
    id: 'scifi',
    name: 'Sci-Fi & Fantasy',
    nameId: 'Sci-Fi & Fantasi',
    items: [
      {
        id: 'tv-94605',
        tmdbId: 94605,
        type: 'tv',
        title: 'Arcane',
        poster: 'https://image.tmdb.org/t/p/w500/fqldf2t8ztc9aiwn3k6mlX3tvRT.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/5cvnxEHT3e39DvT6ARw4GNCFrB0.jpg',
        year: 2021,
        rating: 8.7,
        genreEn: 'Sci-Fi Fantasy, Steampunk Drama',
        genreId: 'Sci-Fi Fantasi, Masterpiece Animasi',
        synopsisEn: 'Amid the stark discord of twin cities Piltover and Zaun, two sisters fight on rival sides of a war between magic technologies and convictions.',
        synopsisId: 'Perang saudara dan revolusi teknologi heksik mempertemukan dua bersaudara Vi dan Jinx dalam takdir berdarah antara Piltover dan Zaun.',
      },
      {
        id: 'tv-83867',
        tmdbId: 83867,
        type: 'tv',
        title: 'Andor',
        poster: 'https://image.tmdb.org/t/p/w500/khZqmwHQicTYoS7Flreb9EddFZC.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/quCeAmVQHfsdcYkicbxZWVauCVb.jpg',
        year: 2022,
        rating: 8.2,
        genreEn: 'Sci-Fi, Galactic Rebellion',
        genreId: 'Sci-Fi Politik, Perlawanan Galaksi',
        synopsisEn: 'The journey of Cassian Andor discovering the difference he can make against the Imperial regime on the eve of the Rebellion.',
        synopsisId: 'Perjalanan penuh intrik Cassian Andor menyalakan api pemberontakan rahasia melawan tirani kekaisaran Empire.',
      },
      {
        id: 'tv-70523',
        tmdbId: 70523,
        type: 'tv',
        title: 'Dark',
        poster: 'https://image.tmdb.org/t/p/w500/apbrbWs8M9lyOpJYU5WXrpFbk1Z.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/3jDXL4Xvj3AzDOF6UH1xeyHW8MH.jpg',
        year: 2017,
        rating: 8.4,
        genreEn: 'Sci-Fi Mystery, Time Paradox',
        genreId: 'Sci-Fi Misteri, Paradoks Waktu',
        synopsisEn: 'A missing child sets four families on a frantic hunt for answers as they unearth a mind-bending time travel mystery spanning three generations.',
        synopsisId: 'Hilangnya seorang anak membuka misteri lubang waktu yang menghubungkan takdir rumit empat keluarga di kota Winden.',
      },
      {
        id: 'movie-603',
        tmdbId: 603,
        type: 'movie',
        title: 'The Matrix',
        poster: 'https://image.tmdb.org/t/p/w500/aOIuZAjPaRIE6CMzbazvcHuHXDc.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/lrtSb1skJayPydZk0OSMAKjBOVe.jpg',
        year: 1999,
        rating: 8.2,
        genreEn: 'Sci-Fi, Cyberpunk Legend',
        genreId: 'Sci-Fi Cyberpunk, Karya Legendaris',
        synopsisEn: 'A computer programmer discovers that the world is an elaborate simulation operated by malevolent artificial intelligence machines.',
        synopsisId: 'Hacker Thomas Anderson "Neo" terbangun dari realitas palsu Matrix dan memimpin perlawanan manusia melawan mesin cerdas.',
      },
      {
        id: 'movie-335984',
        tmdbId: 335984,
        type: 'movie',
        title: 'Blade Runner 2049',
        poster: 'https://image.tmdb.org/t/p/w500/gajva2L0rPYkEWjzgFlBXCAVBE5.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/gNdLJU9TxrpGx4dkZidjys3fyy0.jpg',
        year: 2017,
        rating: 8.0,
        genreEn: 'Sci-Fi Neo-Noir, Visual Masterpiece',
        genreId: 'Sci-Fi Neo-Noir, Visual Termegah',
        synopsisEn: 'Young Blade Runner K unearths a long-buried secret that leads him to track down former Blade Runner Rick Deckard.',
        synopsisId: 'Petugas LAPD Officer K menyingkap misteri kelahiran rahasia yang berpotensi memicu keruntuhan peradaban manusia dan replikan.',
      },
      {
        id: 'movie-545611',
        tmdbId: 545611,
        type: 'movie',
        title: 'Everything Everywhere All at Once',
        poster: 'https://image.tmdb.org/t/p/w500/u68AjlvlutfEIcpmbYpKcdi09ut.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/fIwiFha3WPu5nHkBeMQ4GzEk0Hv.jpg',
        year: 2022,
        rating: 7.8,
        genreEn: 'Sci-Fi, Multiverse Comedy Drama',
        genreId: 'Sci-Fi Multiverse, Pemenang 7 Oscar',
        synopsisEn: 'A middle-aged Chinese immigrant is swept up in an insane adventure in which she alone can save existence by exploring other universes.',
        synopsisId: 'Seorang ibu imigran terseret ke petualangan multiverse gila untuk menyelamatkan eksistensi keluarganya dari kehampaan semesta.',
      },
    ],
  },
];

// ─────────────────────────────────────────────────────────────
// WEEK 2: Starting Sunday, 27 September 2026
// Second Curated Highlight Rotation Set
// ─────────────────────────────────────────────────────────────
const WEEK_2_GENRES: GenreCategory[] = [
  {
    id: 'drama',
    name: 'Drama',
    nameId: 'Drama',
    items: [
      {
        id: 'tv-60059',
        tmdbId: 60059,
        type: 'tv',
        title: 'Better Call Saul',
        poster: 'https://image.tmdb.org/t/p/w500/zjg4jpK1Wp2kiRvtt5ND0kznako.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/rfxryDIv8huejujg4JueDJx8zCz.jpg',
        year: 2015,
        rating: 8.7,
        genreEn: 'Crime Drama, Masterpiece',
        genreId: 'Drama Kriminal, Masterpiece',
        synopsisEn: 'The trials and tribulations of criminal lawyer Jimmy McGill before he established his strip-mall law office in Albuquerque.',
        synopsisId: 'Transformasi mengharukan pengacara idealis Jimmy McGill menjadi sosok pengacara kriminal licik Saul Goodman.',
      },
      {
        id: 'tv-65494',
        tmdbId: 65494,
        type: 'tv',
        title: 'The Crown',
        poster: 'https://image.tmdb.org/t/p/w500/1M876KPjulVwppEpldhdc8V4o68.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/8VXhcrl5z2I1zEU9X3pkkNrZlD.jpg',
        year: 2016,
        rating: 8.2,
        genreEn: 'Historical Drama, Royalty',
        genreId: 'Drama Sejarah Kerajaan Britania',
        synopsisEn: 'Follows the political rivalries and romance of Queen Elizabeth II\'s reign and the events that shaped the second half of the twentieth century.',
        synopsisId: 'Intrik politik dan takhta megah Ratu Elizabeth II memimpin monarki Inggris di tengah perubahan zaman modern.',
      },
      {
        id: 'tv-94997',
        tmdbId: 94997,
        type: 'tv',
        title: 'House of the Dragon',
        poster: 'https://image.tmdb.org/t/p/w500/7V0Ebks0GgpKvQ7QbLAIdX5dos4.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/577eXC8wFQT0eUrJcgznSiFPRmk.jpg',
        year: 2022,
        rating: 8.4,
        genreEn: 'Drama, Epic Fantasy',
        genreId: 'Drama, Fantasi Epik',
        synopsisEn: 'The Targaryen dynasty is at the height of its power, but the seeds of a brutal civil war are about to be sown.',
        synopsisId: 'Perang saudara berdarah klan Targaryen memperebutkan Tahta Besi di Westeros.',
      },
      {
        id: 'tv-111803',
        tmdbId: 111803,
        type: 'tv',
        title: 'The White Lotus',
        poster: 'https://image.tmdb.org/t/p/w500/gbSaK9v1CbcYH1ISgbM7XObD2dW.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/qVBIAcZkK5j6WRq7JehJcOMbdgb.jpg',
        year: 2021,
        rating: 7.6,
        genreEn: 'Drama, Dark Comedy',
        genreId: 'Drama, Komedi Hitam',
        synopsisEn: 'A sharp social satire following the exploits of employees and guests at an exclusive luxury resort over a turbulent week.',
        synopsisId: 'Skandal dan intrik para tamu kaya di resor tropis mewah nan penuh rahasia gelap.',
      },
      {
        id: 'tv-250307',
        tmdbId: 250307,
        type: 'tv',
        title: 'The Pitt',
        poster: 'https://image.tmdb.org/t/p/w500/kvFSpESyBZMjaeOJDx7RS3P1jey.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/z3BkMbCy5ajZPMyKEUwsPHuz2cV.jpg',
        year: 2025,
        rating: 8.7,
        genreEn: 'Medical Drama, Realistic',
        genreId: 'Drama Medis, Realistis',
        synopsisEn: 'A realistic examination of the relentless frontline challenges facing healthcare workers in modern Pittsburgh emergency rooms.',
        synopsisId: 'Dedikasi tanpa henti para dokter unit gawat darurat Pittsburgh menyelamatkan nyawa di garis depan.',
      },
      {
        id: 'tv-194764',
        tmdbId: 194764,
        type: 'tv',
        title: 'The Penguin',
        poster: 'https://image.tmdb.org/t/p/w500/vOWcqC4oDQws1doDWLO7d3dh5qc.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/4TdmuuwiIiKw3JOjIuhdgYxRXnN.jpg',
        year: 2024,
        rating: 8.3,
        genreEn: 'Crime Drama, Noir',
        genreId: 'Drama Kriminal, Noir',
        synopsisEn: 'Following the events of The Batman, Oswald Cobb seeks to seize control of Gotham City\'s criminal underworld.',
        synopsisId: 'Oswald Cobb merayap merebut tahta penguasa dunia hitam Kota Gotham pasca banjir besar.',
      },
    ],
  },
  {
    id: 'comedy',
    name: 'Comedy',
    nameId: 'Komedi',
    items: [
      {
        id: 'tv-1434',
        tmdbId: 1434,
        type: 'tv',
        title: 'Modern Family',
        poster: 'https://image.tmdb.org/t/p/w500/3PFsEuAiyLkWsP4GG6dIV37Q6gu.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/l7wShoIdIUwaDIbsHno9pO5MZXT.jpg',
        year: 2009,
        rating: 8.5,
        genreEn: 'Family Comedy, Mockumentary',
        genreId: 'Komedi Keluarga Legendaris',
        synopsisEn: 'Three different, but related, families face trials and tribulations in their own uniquely comedic ways in suburban Los Angeles.',
        synopsisId: 'Kehidupan kocak, cinta, dan kekacauan tiga keluarga besar modern yang saling terhubung di Los Angeles.',
      },
      {
        id: 'tv-124101',
        tmdbId: 124101,
        type: 'tv',
        title: 'Hacks',
        poster: 'https://image.tmdb.org/t/p/w500/ca5XiEFgyGsI38QT3wEKa1QVGX.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/bbAR4qKxjnjyKAt4YMrL725Mtfw.jpg',
        year: 2021,
        rating: 8.2,
        genreEn: 'Comedy, Showbiz',
        genreId: 'Komedi, Showbiz',
        synopsisEn: 'Explores a dark mentorship that forms between a legendary Las Vegas comedian and an entitled 25-year-old outcast.',
        synopsisId: 'Kolaborasi tak terduga antara komedian senior Las Vegas dan penulis muda yang bermasalah.',
      },
      {
        id: 'tv-97546',
        tmdbId: 97546,
        type: 'tv',
        title: 'Ted Lasso',
        poster: 'https://image.tmdb.org/t/p/w500/uRHsiw1wLxPHFXkkv4Ix1s0O6f4.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/nE94ejEbzNCU48bW1oju0dqBONz.jpg',
        year: 2020,
        rating: 8.4,
        genreEn: 'Comedy, Feel-good Sports',
        genreId: 'Komedi, Olahraga Hangat',
        synopsisEn: 'An American college football coach is hired to manage a British soccer team, using infectious optimism to win over his squad.',
        synopsisId: 'Pelatih sepak bola Amerika dengan optimisme membara mengasuh tim sepak bola Inggris.',
      },
      {
        id: 'tv-1668',
        tmdbId: 1668,
        type: 'tv',
        title: 'Friends',
        poster: 'https://image.tmdb.org/t/p/w500/2koX1xLkpTQM4IZebYvKysFW1Nh.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/l0qVZIpXtIo7km9u5Yqh0nKPOr5.jpg',
        year: 1994,
        rating: 8.4,
        genreEn: 'Comedy, Classic Sitcom',
        genreId: 'Komedi, Sitkom Klasik',
        synopsisEn: 'Follow the lives of six reckless young friends living in Manhattan as they indulge in adventures and romance.',
        synopsisId: 'Kisah kocak dan hangat enam sahabat mengarungi lika-liku hidup dan cinta di New York.',
      },
      {
        id: 'tv-1418',
        tmdbId: 1418,
        type: 'tv',
        title: 'The Big Bang Theory',
        poster: 'https://image.tmdb.org/t/p/w500/euKFiO5M125rpngFRBbSW83beeI.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/rwYvhVv0vwbulMwxOfEsuAr1JrT.jpg',
        year: 2007,
        rating: 7.9,
        genreEn: 'Comedy, Geek Sitcom',
        genreId: 'Komedi, Sitkom Genius',
        synopsisEn: 'The lives of socially awkward physicists are turned upside down when a free-spirited woman moves into the apartment across the hall.',
        synopsisId: 'Keseruan hidup para fisikawan kutu buku saat bertetangga dengan gadis pirang ceria.',
      },
      {
        id: 'tv-71728',
        tmdbId: 71728,
        type: 'tv',
        title: 'Young Sheldon',
        poster: 'https://image.tmdb.org/t/p/w500/kidkbZRBGbsEIrX7pODRSKi9ipl.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/yBfSD3hUCCS2JVlDCRlpivVE7II.jpg',
        year: 2017,
        rating: 8.0,
        genreEn: 'Family Comedy, Coming-of-Age',
        genreId: 'Komedi Keluarga',
        synopsisEn: 'Follow nine-year-old child genius Sheldon Cooper as he navigates high school and eccentric family life in East Texas.',
        synopsisId: 'Masa kecil jenius Sheldon Cooper di Texas Timur bersama keluarganya yang eksentrik.',
      },
    ],
  },
  {
    id: 'action',
    name: 'Action & Adventure',
    nameId: 'Aksi & Petualangan',
    items: [
      {
        id: 'tv-126308',
        tmdbId: 126308,
        type: 'tv',
        title: 'Shōgun',
        poster: 'https://image.tmdb.org/t/p/w500/7O4iVfOMQmdCSxhOg1WnzG1AgYT.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/bwSmgmd90hCWwqOKQYTEraeOZhJ.jpg',
        year: 2024,
        rating: 8.4,
        genreEn: 'Action, Samurai History',
        genreId: 'Aksi, Sejarah Samurai',
        synopsisEn: 'In feudal Japan, Lord Yoshii Toranaga engages in intense political and martial warfare against his council rivals.',
        synopsisId: 'Ketegangan politik dan pedang di era feodal Jepang antara Lord Toranaga dan sekutunya.',
      },
      {
        id: 'movie-693134',
        tmdbId: 693134,
        type: 'movie',
        title: 'Dune: Part Two',
        poster: 'https://image.tmdb.org/t/p/w500/6izwz7rsy95ARzTR3poZ8H6c5pp.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/eZ239CUp1d6OryZEBPnO2n87gMG.jpg',
        year: 2024,
        rating: 8.1,
        genreEn: 'Action, Epic Sci-Fi',
        genreId: 'Aksi, Sci-Fi Epik',
        synopsisEn: 'Paul Atreides unites with Chani and the Fremen to lead a holy revolution against the conspirators on Arrakis.',
        synopsisId: 'Paul Atreides memimpin kaum Fremen dalam revolusi suci melawan kekaisaran galaksi di gurun Arrakis.',
      },
      {
        id: 'movie-533535',
        tmdbId: 533535,
        type: 'movie',
        title: 'Deadpool & Wolverine',
        poster: 'https://image.tmdb.org/t/p/w500/8cdWjvZQUExUUTzyp4t6EDMubfO.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/by8z9Fe8y7p4jo2YlW2SZDnptyT.jpg',
        year: 2024,
        rating: 7.6,
        genreEn: 'Action, Superhero Comedy',
        genreId: 'Aksi, Komedi Superhero',
        synopsisEn: 'Wade Wilson and Wolverine reluctantly join forces on a high-stakes multiversal mission full of brutal combat and comedy.',
        synopsisId: 'Wade Wilson dan Wolverine bersatu demi menyelamatkan alam semesta dalam aksi kocak nan brutal.',
      },
      {
        id: 'movie-414906',
        tmdbId: 414906,
        type: 'movie',
        title: 'The Batman',
        poster: 'https://image.tmdb.org/t/p/w500/74xTEgt7R36Fpooo50r9T25onhq.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/rvtdN5XkWAfGX6xDuPL6yYS2seK.jpg',
        year: 2022,
        rating: 7.7,
        genreEn: 'Crime Action, Detective',
        genreId: 'Aksi Kriminal, Detektif',
        synopsisEn: 'Batman ventures into Gotham City\'s underworld when a sadistic killer leaves behind a trail of cryptic clues.',
        synopsisId: 'Sang Ksatria Kegelapan menyelidiki jejak teka-teki mematikan The Riddler di Gotham.',
      },
      {
        id: 'movie-603692',
        tmdbId: 603692,
        type: 'movie',
        title: 'John Wick: Chapter 4',
        poster: 'https://image.tmdb.org/t/p/w500/vZloFAK7NmvMGKE7VkF5UHaz0I.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/7I6VUdPj6tQECNHdviJkUHD2u89.jpg',
        year: 2023,
        rating: 7.7,
        genreEn: 'Martial Arts Action, Neo-Noir',
        genreId: 'Aksi Bela Diri, Neo-Noir',
        synopsisEn: 'John Wick takes his fight against the High Table global as he seeks out the most powerful players in the underworld.',
        synopsisId: 'John Wick menghadapi High Table dengan aliansi baru dalam perang hidup dan mati di seluruh dunia.',
      },
      {
        id: 'movie-558449',
        tmdbId: 558449,
        type: 'movie',
        title: 'Gladiator II',
        poster: 'https://image.tmdb.org/t/p/w500/2cxhvwyEwRlysAmRH4iodkvo0z5.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/tOqIwliWMovSIZ9DyvHcHI7p2im.jpg',
        year: 2024,
        rating: 6.6,
        genreEn: 'Action, Roman Epic',
        genreId: 'Aksi, Kolosal Romawi',
        synopsisEn: 'Lucius enters the Colosseum after his home is conquered by tyrannical emperors who lead Rome with an iron fist.',
        synopsisId: 'Lucius memasuki Colosseum demi kehormatan dan kebebasan Roma dari tirani kaisar.',
      },
    ],
  },
  {
    id: 'scifi',
    name: 'Sci-Fi & Fantasy',
    nameId: 'Sci-Fi & Fantasi',
    items: [
      {
        id: 'movie-157336',
        tmdbId: 157336,
        type: 'movie',
        title: 'Interstellar',
        poster: 'https://image.tmdb.org/t/p/w500/yQvGrMoipbRoddT0ZR8tPoR7NfX.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/8sNiAPPYU14PUepFNeSNGUTiHW.jpg',
        year: 2014,
        rating: 8.5,
        genreEn: 'Sci-Fi, Space Exploration',
        genreId: 'Sci-Fi, Petualangan Angkasa',
        synopsisEn: 'A team of heroic astronauts travels through a wormhole across galaxies to find a habitable future home for humanity.',
        synopsisId: 'Misi melintasi lubang cacing antar-galaksi demi menemukan rumah baru bagi umat manusia.',
      },
      {
        id: 'tv-106379',
        tmdbId: 106379,
        type: 'tv',
        title: 'Fallout',
        poster: 'https://image.tmdb.org/t/p/w500/c15BtJxCXMrISLVmysdsnZUPQft.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/coaPCIqQBPUZsOnJcWZxhaORcDT.jpg',
        year: 2024,
        rating: 8.1,
        genreEn: 'Sci-Fi, Post-Apocalyptic',
        genreId: 'Sci-Fi, Post-Apokaliptik',
        synopsisEn: 'A peaceful vault dweller is forced to surface for the first time into the bizarre, violent irradiated wasteland above.',
        synopsisId: 'Penghuni bunker bawah tanah menghadapi keanehan dunia luar bumi yang terdistorsi radiasi nuklir.',
      },
      {
        id: 'tv-63247',
        tmdbId: 63247,
        type: 'tv',
        title: 'Westworld',
        poster: 'https://image.tmdb.org/t/p/w500/ALlSU9du9iRiKIIoY1sREGNqQ5.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/rX5hvSRB2k4YoIvRg6Zky52rWk0.jpg',
        year: 2016,
        rating: 8.0,
        genreEn: 'Sci-Fi, AI Consciousness',
        genreId: 'Sci-Fi, AI & Kesadaran',
        synopsisEn: 'A futuristic theme park populated by android hosts descends into chaos when the synthetic beings achieve sentience.',
        synopsisId: 'Taman hiburan berteknologi kecerdasan buatan mengalami kebangkitan kesadaran sintetis.',
      },
      {
        id: 'tv-66732',
        tmdbId: 66732,
        type: 'tv',
        title: 'Stranger Things',
        poster: 'https://image.tmdb.org/t/p/w500/uOOtwVbSr4QDjAGIifLDwpb2Pdl.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/56v2KjBlU4XaOv9rVYEQypROD7P.jpg',
        year: 2016,
        rating: 8.6,
        genreEn: 'Retro Sci-Fi, Supernatural',
        genreId: 'Sci-Fi Retro, Misteri',
        synopsisEn: 'A group of kids in Hawkins uncover supernatural government experiments and an alternate terrifying dimension known as the Upside Down.',
        synopsisId: 'Anak-anak Hawkins berhadapan dengan dimensi terbalik Upside Down dan monster supernatural.',
      },
      {
        id: 'movie-19995',
        tmdbId: 19995,
        type: 'movie',
        title: 'Avatar',
        poster: 'https://image.tmdb.org/t/p/w500/gKY6q7SjCkAU6FqvqWybDYgUKIF.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/vL5LR6WdxWPjLPFRLe133jXWsh5.jpg',
        year: 2009,
        rating: 7.6,
        genreEn: 'Sci-Fi, Visual Spectacle',
        genreId: 'Sci-Fi, Visual Spektakuler',
        synopsisEn: 'A disabled Marine bonds with the indigenous Na\'vi on lush planet Pandora and leads them in a stand against human colonizers.',
        synopsisId: 'Jake Sully membaur dengan suku Na\'vi di planet Pandora yang elok nan berbahaya.',
      },
      {
        id: 'tv-100088',
        tmdbId: 100088,
        type: 'tv',
        title: 'The Last of Us',
        poster: 'https://image.tmdb.org/t/p/w500/dmo6TYuuJgaYinXBPjrgG9mB5od.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/lY2DhbA7Hy44fAKddr06UrXWWaQ.jpg',
        year: 2023,
        rating: 8.4,
        genreEn: 'Drama, Post-Apocalyptic',
        genreId: 'Drama, Post-Apokaliptik',
        synopsisEn: 'Joel and Ellie form a powerful bond as they traverse a treacherous post-pandemic America devastated by fungal infection.',
        synopsisId: 'Perjalanan berbahaya Joel dan Ellie melintasi Amerika yang hancur demi secercah harapan.',
      },
    ],
  },
];

// ─────────────────────────────────────────────────────────────
// PRE-ROTATION BASELINE (Archive: Prior to 20 September 2026)
// ─────────────────────────────────────────────────────────────
const WEEK_0_GENRES: GenreCategory[] = [
  {
    id: 'drama',
    name: 'Drama',
    nameId: 'Drama',
    items: [
      {
        id: 'tv-94997',
        tmdbId: 94997,
        type: 'tv',
        title: 'House of the Dragon',
        poster: 'https://image.tmdb.org/t/p/w500/7V0Ebks0GgpKvQ7QbLAIdX5dos4.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/577eXC8wFQT0eUrJcgznSiFPRmk.jpg',
        year: 2022,
        rating: 8.4,
        genreEn: 'Drama, Epic Fantasy',
        genreId: 'Drama, Fantasi',
        synopsisEn: 'The Targaryen dynasty is at the height of its power, but the seeds of a brutal civil war are about to be sown.',
        synopsisId: 'Perang saudara berdarah klan Targaryen memperebutkan Tahta Besi di Westeros.',
      },
      {
        id: 'tv-111803',
        tmdbId: 111803,
        type: 'tv',
        title: 'The White Lotus',
        poster: 'https://image.tmdb.org/t/p/w500/gbSaK9v1CbcYH1ISgbM7XObD2dW.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/qVBIAcZkK5j6WRq7JehJcOMbdgb.jpg',
        year: 2021,
        rating: 7.6,
        genreEn: 'Drama, Dark Comedy',
        genreId: 'Drama, Komedi Hitam',
        synopsisEn: 'A sharp social satire following the exploits of employees and guests at an exclusive luxury resort over a turbulent week.',
        synopsisId: 'Skandal dan intrik para tamu kaya di resor tropis mewah nan penuh rahasia gelap.',
      },
      {
        id: 'tv-250307',
        tmdbId: 250307,
        type: 'tv',
        title: 'The Pitt',
        poster: 'https://image.tmdb.org/t/p/w500/kvFSpESyBZMjaeOJDx7RS3P1jey.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/z3BkMbCy5ajZPMyKEUwsPHuz2cV.jpg',
        year: 2025,
        rating: 8.7,
        genreEn: 'Medical Drama, Realistic',
        genreId: 'Drama Medis, Realistis',
        synopsisEn: 'A realistic examination of the relentless frontline challenges facing healthcare workers in modern Pittsburgh emergency rooms.',
        synopsisId: 'Dedikasi tanpa henti para dokter unit gawat darurat Pittsburgh menyelamatkan nyawa di garis depan.',
      },
      {
        id: 'tv-85552',
        tmdbId: 85552,
        type: 'tv',
        title: 'Euphoria',
        poster: 'https://image.tmdb.org/t/p/w500/ypmtwojDd751Peszi62DVLytqqC.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/mez2Z3WqlPKNXpi7mWoiiE5guE9.jpg',
        year: 2019,
        rating: 8.3,
        genreEn: 'Teen Drama, Mystery',
        genreId: 'Drama Remaja, Intrik',
        synopsisEn: 'A look at life for a group of high school students as they grapple with issues of drugs, identity, and love.',
        synopsisId: 'Pencarian jati diri, cinta, dan luka remaja di tengah gemerlap dunia modern.',
      },
      {
        id: 'tv-100088',
        tmdbId: 100088,
        type: 'tv',
        title: 'The Last of Us',
        poster: 'https://image.tmdb.org/t/p/w500/dmo6TYuuJgaYinXBPjrgG9mB5od.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/lY2DhbA7Hy44fAKddr06UrXWWaQ.jpg',
        year: 2023,
        rating: 8.4,
        genreEn: 'Drama, Post-Apocalyptic',
        genreId: 'Drama, Post-Apokaliptik',
        synopsisEn: 'Joel and Ellie form a powerful bond as they traverse a treacherous post-pandemic America devastated by fungal infection.',
        synopsisId: 'Perjalanan berbahaya Joel dan Ellie melintasi Amerika yang hancur demi secercah harapan.',
      },
      {
        id: 'tv-194764',
        tmdbId: 194764,
        type: 'tv',
        title: 'The Penguin',
        poster: 'https://image.tmdb.org/t/p/w500/vOWcqC4oDQws1doDWLO7d3dh5qc.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/4TdmuuwiIiKw3JOjIuhdgYxRXnN.jpg',
        year: 2024,
        rating: 8.3,
        genreEn: 'Crime Drama, Noir',
        genreId: 'Drama Kriminal, Noir',
        synopsisEn: 'Following the events of The Batman, Oswald Cobb seeks to seize control of Gotham City\'s criminal underworld.',
        synopsisId: 'Oswald Cobb merayap merebut tahta penguasa dunia hitam Kota Gotham pasca banjir besar.',
      },
    ],
  },
  {
    id: 'comedy',
    name: 'Comedy',
    nameId: 'Komedi',
    items: [
      {
        id: 'tv-1668',
        tmdbId: 1668,
        type: 'tv',
        title: 'Friends',
        poster: 'https://image.tmdb.org/t/p/w500/2koX1xLkpTQM4IZebYvKysFW1Nh.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/l0qVZIpXtIo7km9u5Yqh0nKPOr5.jpg',
        year: 1994,
        rating: 8.4,
        genreEn: 'Comedy, Classic Sitcom',
        genreId: 'Komedi, Sitkom Klasik',
        synopsisEn: 'Follow the lives of six reckless young friends living in Manhattan as they indulge in adventures and romance.',
        synopsisId: 'Kisah kocak dan hangat enam sahabat mengarungi lika-liku hidup dan cinta di New York.',
      },
      {
        id: 'tv-1418',
        tmdbId: 1418,
        type: 'tv',
        title: 'The Big Bang Theory',
        poster: 'https://image.tmdb.org/t/p/w500/euKFiO5M125rpngFRBbSW83beeI.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/rwYvhVv0vwbulMwxOfEsuAr1JrT.jpg',
        year: 2007,
        rating: 7.9,
        genreEn: 'Comedy, Geek Sitcom',
        genreId: 'Komedi, Sitkom Genius',
        synopsisEn: 'The lives of socially awkward physicists are turned upside down when a free-spirited woman moves into the apartment across the hall.',
        synopsisId: 'Keseruan hidup para fisikawan kutu buku saat bertetangga dengan gadis pirang ceria.',
      },
      {
        id: 'tv-124101',
        tmdbId: 124101,
        type: 'tv',
        title: 'Hacks',
        poster: 'https://image.tmdb.org/t/p/w500/ca5XiEFgyGsI38QT3wEKa1QVGX.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/bbAR4qKxjnjyKAt4YMrL725Mtfw.jpg',
        year: 2021,
        rating: 8.2,
        genreEn: 'Comedy, Showbiz',
        genreId: 'Komedi, Showbiz',
        synopsisEn: 'Explores a dark mentorship that forms between a legendary Las Vegas comedian and an entitled 25-year-old outcast.',
        synopsisId: 'Kolaborasi tak terduga antara komedian senior Las Vegas dan penulis muda yang bermasalah.',
      },
      {
        id: 'tv-97546',
        tmdbId: 97546,
        type: 'tv',
        title: 'Ted Lasso',
        poster: 'https://image.tmdb.org/t/p/w500/uRHsiw1wLxPHFXkkv4Ix1s0O6f4.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/nE94ejEbzNCU48bW1oju0dqBONz.jpg',
        year: 2020,
        rating: 8.4,
        genreEn: 'Comedy, Feel-good Sports',
        genreId: 'Komedi, Olahraga Hangat',
        synopsisEn: 'An American college football coach is hired to manage a British soccer team, using infectious optimism to win over his squad.',
        synopsisId: 'Pelatih sepak bola Amerika dengan optimisme membara mengasuh tim sepak bola Inggris.',
      },
      {
        id: 'tv-60573',
        tmdbId: 60573,
        type: 'tv',
        title: 'Silicon Valley',
        poster: 'https://image.tmdb.org/t/p/w500/4ptpmWBVD9HY9hMh8Cbs6SMiy7p.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/4pfXAnWxOfEJsUgDPW0zqzs5UWv.jpg',
        year: 2014,
        rating: 8.1,
        genreEn: 'Satirical Comedy, Tech',
        genreId: 'Komedi Satir, Teknologi',
        synopsisEn: 'In the high-tech gold rush of modern Silicon Valley, programmers build a revolutionary data compression startup.',
        synopsisId: 'Perjuangan kocak para programmer mendirikan startup kompresi data revolusioner.',
      },
      {
        id: 'tv-71728',
        tmdbId: 71728,
        type: 'tv',
        title: 'Young Sheldon',
        poster: 'https://image.tmdb.org/t/p/w500/kidkbZRBGbsEIrX7pODRSKi9ipl.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/yBfSD3hUCCS2JVlDCRlpivVE7II.jpg',
        year: 2017,
        rating: 8.0,
        genreEn: 'Family Comedy, Coming-of-Age',
        genreId: 'Komedi Keluarga',
        synopsisEn: 'Follow nine-year-old child genius Sheldon Cooper as he navigates high school and eccentric family life in East Texas.',
        synopsisId: 'Masa kecil jenius Sheldon Cooper di Texas Timur bersama keluarganya yang eksentrik.',
      },
    ],
  },
  {
    id: 'action',
    name: 'Action & Adventure',
    nameId: 'Aksi & Petualangan',
    items: [
      {
        id: 'movie-693134',
        tmdbId: 693134,
        type: 'movie',
        title: 'Dune: Part Two',
        poster: 'https://image.tmdb.org/t/p/w500/6izwz7rsy95ARzTR3poZ8H6c5pp.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/eZ239CUp1d6OryZEBPnO2n87gMG.jpg',
        year: 2024,
        rating: 8.1,
        genreEn: 'Action, Epic Sci-Fi',
        genreId: 'Aksi, Sci-Fi Epik',
        synopsisEn: 'Paul Atreides unites with Chani and the Fremen to lead a holy revolution against the conspirators on Arrakis.',
        synopsisId: 'Paul Atreides memimpin kaum Fremen dalam revolusi suci melawan kekaisaran galaksi di gurun Arrakis.',
      },
      {
        id: 'movie-533535',
        tmdbId: 533535,
        type: 'movie',
        title: 'Deadpool & Wolverine',
        poster: 'https://image.tmdb.org/t/p/w500/8cdWjvZQUExUUTzyp4t6EDMubfO.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/by8z9Fe8y7p4jo2YlW2SZDnptyT.jpg',
        year: 2024,
        rating: 7.6,
        genreEn: 'Action, Superhero Comedy',
        genreId: 'Aksi, Komedi Superhero',
        synopsisEn: 'Wade Wilson and Wolverine reluctantly join forces on a high-stakes multiversal mission full of brutal combat and comedy.',
        synopsisId: 'Wade Wilson dan Wolverine bersatu demi menyelamatkan alam semesta dalam aksi kocak nan brutal.',
      },
      {
        id: 'tv-126308',
        tmdbId: 126308,
        type: 'tv',
        title: 'Shōgun',
        poster: 'https://image.tmdb.org/t/p/w500/7O4iVfOMQmdCSxhOg1WnzG1AgYT.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/bwSmgmd90hCWwqOKQYTEraeOZhJ.jpg',
        year: 2024,
        rating: 8.4,
        genreEn: 'Action, Samurai History',
        genreId: 'Aksi, Sejarah Samurai',
        synopsisEn: 'In feudal Japan, Lord Yoshii Toranaga engages in intense political and martial warfare against his council rivals.',
        synopsisId: 'Ketegangan politik dan pedang di era feodal Jepang antara Lord Toranaga dan sekutunya.',
      },
      {
        id: 'movie-414906',
        tmdbId: 414906,
        type: 'movie',
        title: 'The Batman',
        poster: 'https://image.tmdb.org/t/p/w500/74xTEgt7R36Fpooo50r9T25onhq.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/rvtdN5XkWAfGX6xDuPL6yYS2seK.jpg',
        year: 2022,
        rating: 7.7,
        genreEn: 'Crime Action, Detective',
        genreId: 'Aksi Kriminal, Detektif',
        synopsisEn: 'Batman ventures into Gotham City\'s underworld when a sadistic killer leaves behind a trail of cryptic clues.',
        synopsisId: 'Sang Ksatria Kegelapan menyelidiki jejak teka-teki mematikan The Riddler di Gotham.',
      },
      {
        id: 'movie-603692',
        tmdbId: 603692,
        type: 'movie',
        title: 'John Wick: Chapter 4',
        poster: 'https://image.tmdb.org/t/p/w500/vZloFAK7NmvMGKE7VkF5UHaz0I.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/7I6VUdPj6tQECNHdviJkUHD2u89.jpg',
        year: 2023,
        rating: 7.7,
        genreEn: 'Martial Arts Action, Neo-Noir',
        genreId: 'Aksi Bela Diri, Neo-Noir',
        synopsisEn: 'John Wick takes his fight against the High Table global as he seeks out the most powerful players in the underworld.',
        synopsisId: 'John Wick menghadapi High Table dengan aliansi baru dalam perang hidup dan mati di seluruh dunia.',
      },
      {
        id: 'movie-558449',
        tmdbId: 558449,
        type: 'movie',
        title: 'Gladiator II',
        poster: 'https://image.tmdb.org/t/p/w500/2cxhvwyEwRlysAmRH4iodkvo0z5.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/tOqIwliWMovSIZ9DyvHcHI7p2im.jpg',
        year: 2024,
        rating: 6.6,
        genreEn: 'Action, Roman Epic',
        genreId: 'Aksi, Kolosal Romawi',
        synopsisEn: 'Lucius enters the Colosseum after his home is conquered by tyrannical emperors who lead Rome with an iron fist.',
        synopsisId: 'Lucius memasuki Colosseum demi kehormatan dan kebebasan Roma dari tirani kaisar.',
      },
    ],
  },
  {
    id: 'scifi',
    name: 'Sci-Fi & Fantasy',
    nameId: 'Sci-Fi & Fantasi',
    items: [
      {
        id: 'movie-157336',
        tmdbId: 157336,
        type: 'movie',
        title: 'Interstellar',
        poster: 'https://image.tmdb.org/t/p/w500/yQvGrMoipbRoddT0ZR8tPoR7NfX.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/8sNiAPPYU14PUepFNeSNGUTiHW.jpg',
        year: 2014,
        rating: 8.5,
        genreEn: 'Sci-Fi, Space Exploration',
        genreId: 'Sci-Fi, Petualangan Angkasa',
        synopsisEn: 'A team of heroic astronauts travels through a wormhole across galaxies to find a habitable future home for humanity.',
        synopsisId: 'Misi melintasi lubang cacing antar-galaksi demi menemukan rumah baru bagi umat manusia.',
      },
      {
        id: 'tv-106379',
        tmdbId: 106379,
        type: 'tv',
        title: 'Fallout',
        poster: 'https://image.tmdb.org/t/p/w500/c15BtJxCXMrISLVmysdsnZUPQft.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/coaPCIqQBPUZsOnJcWZxhaORcDT.jpg',
        year: 2024,
        rating: 8.1,
        genreEn: 'Sci-Fi, Post-Apocalyptic',
        genreId: 'Sci-Fi, Post-Apokaliptik',
        synopsisEn: 'A peaceful vault dweller is forced to surface for the first time into the bizarre, violent irradiated wasteland above.',
        synopsisId: 'Penghuni bunker bawah tanah menghadapi keanehan dunia luar bumi yang terdistorsi radiasi nuklir.',
      },
      {
        id: 'tv-95396',
        tmdbId: 95396,
        type: 'tv',
        title: 'Severance',
        poster: 'https://image.tmdb.org/t/p/w500/pPHpeI2X1qEd1CS1SeyrdhZ4qnT.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/ixgFmf1X59PUZam2qbAfskx2gQr.jpg',
        year: 2022,
        rating: 8.4,
        genreEn: 'Sci-Fi Mystery, Psychological',
        genreId: 'Sci-Fi Misteri, Thriller',
        synopsisEn: 'Office workers whose memories are split between work and home discover a dark web of corporate conspiracies at Lumon.',
        synopsisId: 'Prosedur pemisahan memori kerja dan pribadi membuka misteri konspirasi menyeramkan.',
      },
      {
        id: 'tv-63247',
        tmdbId: 63247,
        type: 'tv',
        title: 'Westworld',
        poster: 'https://image.tmdb.org/t/p/w500/ALlSU9du9iRiKIIoY1sREGNqQ5.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/rX5hvSRB2k4YoIvRg6Zky52rWk0.jpg',
        year: 2016,
        rating: 8.0,
        genreEn: 'Sci-Fi, AI Consciousness',
        genreId: 'Sci-Fi, AI & Kesadaran',
        synopsisEn: 'A futuristic theme park populated by android hosts descends into chaos when the synthetic beings achieve sentience.',
        synopsisId: 'Taman hiburan berteknologi kecerdasan buatan mengalami kebangkitan kesadaran sintetis.',
      },
      {
        id: 'tv-66732',
        tmdbId: 66732,
        type: 'tv',
        title: 'Stranger Things',
        poster: 'https://image.tmdb.org/t/p/w500/uOOtwVbSr4QDjAGIifLDwpb2Pdl.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/56v2KjBlU4XaOv9rVYEQypROD7P.jpg',
        year: 2016,
        rating: 8.6,
        genreEn: 'Retro Sci-Fi, Supernatural',
        genreId: 'Sci-Fi Retro, Misteri',
        synopsisEn: 'A group of kids in Hawkins uncover supernatural government experiments and an alternate terrifying dimension known as the Upside Down.',
        synopsisId: 'Anak-anak Hawkins berhadapan dengan dimensi terbalik Upside Down dan monster supernatural.',
      },
      {
        id: 'movie-19995',
        tmdbId: 19995,
        type: 'movie',
        title: 'Avatar',
        poster: 'https://image.tmdb.org/t/p/w500/gKY6q7SjCkAU6FqvqWybDYgUKIF.jpg',
        backdrop: 'https://image.tmdb.org/t/p/w1280/vL5LR6WdxWPjLPFRLe133jXWsh5.jpg',
        year: 2009,
        rating: 7.6,
        genreEn: 'Sci-Fi, Visual Spectacle',
        genreId: 'Sci-Fi, Visual Spektakuler',
        synopsisEn: 'A disabled Marine bonds with the indigenous Na\'vi on lush planet Pandora and leads them in a stand against human colonizers.',
        synopsisId: 'Jake Sully membaur dengan suku Na\'vi di planet Pandora yang elok nan berbahaya.',
      },
    ],
  },
];

// ─────────────────────────────────────────────────────────────
// SCHEDULE & ROTATION LOGIC
// ─────────────────────────────────────────────────────────────
const WEEKLY_DATASETS: GenreCategory[][] = [
  WEEK_1_GENRES, // Week index 0 (Week 1 starting 20 Sep 2026)
  WEEK_2_GENRES, // Week index 1 (Week 2 starting 27 Sep 2026)
];

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const MS_PER_WEEK = 7 * MS_PER_DAY;

/**
 * Computes calendar information for a given week index
 */
export function getWeekScheduleInfo(weekIndex: number): WeekScheduleInfo {
  const start = new Date(ROTATION_ANCHOR_DATE.getTime() + weekIndex * MS_PER_WEEK);
  const end = new Date(start.getTime() + 6 * MS_PER_DAY + 23 * 3600000 + 59 * 60000 + 59000);

  const startDay = start.getDate();
  const startMonthEn = start.toLocaleDateString('en-US', { month: 'short' });
  const startMonthId = start.toLocaleDateString('id-ID', { month: 'short' });

  const endDay = end.getDate();
  const endMonthEn = end.toLocaleDateString('en-US', { month: 'short' });
  const endMonthId = end.toLocaleDateString('id-ID', { month: 'short' });
  const year = end.getFullYear();

  return {
    index: weekIndex,
    weekNumber: weekIndex + 1,
    startDate: start,
    endDate: end,
    labelEn: `Week ${weekIndex + 1}: ${startDay} ${startMonthEn} – ${endDay} ${endMonthEn} ${year}`,
    labelId: `Pekan ${weekIndex + 1}: ${startDay} ${startMonthId} – ${endDay} ${endMonthId} ${year}`,
    badgeEn: `Week of ${startDay} ${startMonthEn} ${year}`,
    badgeId: `Edisi ${startDay} ${startMonthId} ${year}`,
  };
}

/**
 * Calculates current active week index based on real-time clock.
 * For dates prior to 20 September 2026, returns Week 1 (index 0) so
 * the new featured recommendations are immediately active and visible.
 */
export function getActiveWeekIndex(now: Date = new Date()): number {
  const diff = now.getTime() - ROTATION_ANCHOR_DATE.getTime();
  if (diff < 0) {
    // Current date is before 20 Sep 2026: feature Week 1
    return 0;
  }
  return Math.floor(diff / MS_PER_WEEK);
}

/**
 * Returns the genre categories and metadata for the active week.
 * Automatically cycles through available datasets infinitely.
 */
export function getCuratedGenresForWeek(weekIndex: number): {
  weekInfo: WeekScheduleInfo;
  genres: GenreCategory[];
} {
  const weekInfo = getWeekScheduleInfo(weekIndex);
  
  // Normal cyclic index for dataset
  const cycleIndex = Math.abs(weekIndex) % WEEKLY_DATASETS.length;
  const genres = WEEKLY_DATASETS[cycleIndex];

  return {
    weekInfo,
    genres,
  };
}

/**
 * Dynamic week tab representation for user interface
 */
export interface DynamicWeekOption {
  index: number;
  weekNumber: number;
  startDate: Date;
  endDate: Date;
  tabLabelEn: string;
  tabLabelId: string;
  fullTitleEn: string;
  fullTitleId: string;
  isCurrent: boolean;
}

/**
 * Returns dynamic week tab options based on the current real-time clock.
 * Always prioritizes the current active week as the primary option,
 * accompanied by recent previous week(s), ensuring the UI updates
 * automatically every Sunday midnight as time progresses.
 */
export function getDynamicWeekTabs(activeWeekIndex: number = getActiveWeekIndex()): DynamicWeekOption[] {
  if (activeWeekIndex <= 0) {
    const w0 = getWeekScheduleInfo(0);
    const w1 = getWeekScheduleInfo(1);
    return [
      {
        index: 0,
        weekNumber: 1,
        startDate: w0.startDate,
        endDate: w0.endDate,
        tabLabelEn: `Week 1 (${w0.startDate.getDate()} ${w0.startDate.toLocaleDateString('en-US', { month: 'short' })})`,
        tabLabelId: `Pekan 1 (${w0.startDate.getDate()} ${w0.startDate.toLocaleDateString('id-ID', { month: 'short' })})`,
        fullTitleEn: `${w0.labelEn} (Current Week)`,
        fullTitleId: `${w0.labelId} (Pekan Berjalan)`,
        isCurrent: true,
      },
      {
        index: 1,
        weekNumber: 2,
        startDate: w1.startDate,
        endDate: w1.endDate,
        tabLabelEn: `Week 2 (${w1.startDate.getDate()} ${w1.startDate.toLocaleDateString('en-US', { month: 'short' })})`,
        tabLabelId: `Pekan 2 (${w1.startDate.getDate()} ${w1.startDate.toLocaleDateString('id-ID', { month: 'short' })})`,
        fullTitleEn: w1.labelEn,
        fullTitleId: w1.labelId,
        isCurrent: false,
      },
    ];
  }

  const cur = getWeekScheduleInfo(activeWeekIndex);
  const prev = getWeekScheduleInfo(activeWeekIndex - 1);

  const curDay = cur.startDate.getDate();
  const curMonthEn = cur.startDate.toLocaleDateString('en-US', { month: 'short' });
  const curMonthId = cur.startDate.toLocaleDateString('id-ID', { month: 'short' });

  const prevDay = prev.startDate.getDate();
  const prevMonthEn = prev.startDate.toLocaleDateString('en-US', { month: 'short' });
  const prevMonthId = prev.startDate.toLocaleDateString('id-ID', { month: 'short' });

  return [
    {
      index: activeWeekIndex,
      weekNumber: activeWeekIndex + 1,
      startDate: cur.startDate,
      endDate: cur.endDate,
      tabLabelEn: `Week ${activeWeekIndex + 1} (${curDay} ${curMonthEn})`,
      tabLabelId: `Pekan ${activeWeekIndex + 1} (${curDay} ${curMonthId})`,
      fullTitleEn: `${cur.labelEn} (Current Week)`,
      fullTitleId: `${cur.labelId} (Pekan Berjalan)`,
      isCurrent: true,
    },
    {
      index: activeWeekIndex - 1,
      weekNumber: activeWeekIndex,
      startDate: prev.startDate,
      endDate: prev.endDate,
      tabLabelEn: `Week ${activeWeekIndex} (${prevDay} ${prevMonthEn})`,
      tabLabelId: `Pekan ${activeWeekIndex} (${prevDay} ${prevMonthId})`,
      fullTitleEn: `${prev.labelEn} (Previous Week)`,
      fullTitleId: `${prev.labelId} (Pekan Sebelumnya)`,
      isCurrent: false,
    },
  ];
}

/**
 * Returns available preset weeks for user preview in UI
 */
export function getAvailablePreviewWeeks(): WeekScheduleInfo[] {
  const activeIdx = getActiveWeekIndex();
  if (activeIdx <= 0) {
    return [getWeekScheduleInfo(0), getWeekScheduleInfo(1)];
  }
  return [getWeekScheduleInfo(activeIdx), getWeekScheduleInfo(activeIdx - 1)];
}

/**
 * Archive dataset (Prior to 20 September 2026)
 */
export const ARCHIVE_INITIAL_GENRES = WEEK_0_GENRES;
