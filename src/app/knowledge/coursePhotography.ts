export type PhotoCover = {
  src: string;
  // Position within the available crop, from top-left (0) to bottom-right (1).
  crop: [number, number];
  mount: [string, string, string];
  border: string;
  label: string;
  title: string;
  reflection: [[number, number, number], [number, number, number]];
};

type PhotoCollection = Readonly<Partial<Record<string, PhotoCover>>>;

export const approvedPhotos: PhotoCollection = {
  "python-programming": {
    src: "/knowledge/orbit-photography/python-programming.webp", crop: [.5, .43],
    mount: ["#35423d", "#192b29", "#273430"], border: "#99a59650",
    label: "#c9d0ba", title: "#f0ebdb", reflection: [[.46,.63,.58], [.91,.83,.66]],
  },
  "computer-organization": {
    src: "/knowledge/orbit-photography/computer-organization.webp", crop: [.5, .40],
    mount: ["#343c43", "#222b32", "#2a3036"], border: "#b1a29754",
    label: "#d7c3ac", title: "#f0eae2", reflection: [[.49,.64,.68], [.88,.72,.60]],
  },
};

export const photoProofs: PhotoCollection = {
  ...approvedPhotos,
  "data-structures-algorithms": {
    src: "/knowledge/orbit-photo-proof/data-structures-algorithms.webp", crop: [.5, 0.72],
    mount: ["#ebe2cd", "#cfbea2", "#e1d3bc"], border: "#71665a61",
    label: "#514737", title: "#302e27", reflection: [[0.69, 0.7, 0.58], [0.96, 0.9, 0.76]],
  },
  "c-programming": {
    src: "/knowledge/orbit-photo-proof/c-programming.webp", crop: [.5, 0.65],
    mount: ["#acbec6", "#90a7b2", "#a9bbc2"], border: "#42586969",
    label: "#283e48", title: "#132d35", reflection: [[0.45, 0.62, 0.69], [0.82, 0.88, 0.9]],
  },
  "cpp-programming": {
    src: "/knowledge/orbit-photo-proof/cpp-programming.webp", crop: [.5, 0.49],
    mount: ["#503c3a", "#302629", "#433438"], border: "#b89d945e",
    label: "#dfc5bb", title: "#f1e6dd", reflection: [[0.62, 0.56, 0.54], [0.86, 0.82, 0.74]],
  },
  "java-programming": {
    src: "/knowledge/orbit-photo-proof/java-programming.webp", crop: [.5, 0.43],
    mount: ["#425765", "#293a49", "#364957"], border: "#a1b3c25a",
    label: "#cbd5d7", title: "#ecede7", reflection: [[0.48, 0.6, 0.7], [0.83, 0.86, 0.85]],
  },
  "operating-systems": {
    src: "/knowledge/orbit-photo-proof/operating-systems.webp", crop: [.5, 0.65],
    mount: ["#42473a", "#252d23", "#32372c"], border: "#b3b29a59",
    label: "#cfd2bb", title: "#eeeade", reflection: [[0.53, 0.63, 0.5], [0.87, 0.82, 0.64]],
  },
  "database-systems": {
    src: "/knowledge/orbit-photo-proof/database-systems.webp", crop: [.5, 0.48],
    mount: ["#483b36", "#2c2524", "#382c29"], border: "#b3a19a59",
    label: "#d6c5b8", title: "#efe8df", reflection: [[0.57, 0.56, 0.55], [0.82, 0.74, 0.69]],
  },
  "compiler-design": {
    src: "/knowledge/orbit-photo-proof/compiler-design.webp", crop: [.5, 0.43],
    mount: ["#dce0d9", "#b6c2c4", "#cbd2cf"], border: "#59656b61",
    label: "#384a50", title: "#23343a", reflection: [[0.58, 0.68, 0.72], [0.9, 0.9, 0.84]],
  },
  "machine-learning": {
    src: "/knowledge/orbit-photo-proof/machine-learning.webp", crop: [.5, 0.55],
    mount: ["#d9dec7", "#bec7aa", "#cdd4bc"], border: "#6671576a",
    label: "#414e37", title: "#293322", reflection: [[0.6, 0.66, 0.51], [0.9, 0.9, 0.74]],
  },
  "deep-learning": {
    src: "/knowledge/orbit-photo-proof/deep-learning.webp", crop: [.5, 0.56],
    mount: ["#4c3934", "#282a29", "#382c28"], border: "#bd917a59",
    label: "#e2bfaa", title: "#efe6de", reflection: [[0.51, 0.61, 0.6], [0.92, 0.7, 0.57]],
  },
  "web-development": {
    src: "/knowledge/orbit-photo-proof/web-development.webp", crop: [.5, 0.55],
    mount: ["#dae5e8", "#b8cdd1", "#ccdce1"], border: "#52667467",
    label: "#3d515a", title: "#283b45", reflection: [[0.58, 0.7, 0.75], [0.9, 0.94, 0.95]],
  },
  "linux-systems": {
    src: "/knowledge/orbit-photo-proof/linux-systems.webp", crop: [.5, 0.51],
    mount: ["#3d4141", "#242728", "#323636"], border: "#adb1b057",
    label: "#d0d2d0", title: "#edeeeb", reflection: [[0.57, 0.58, 0.58], [0.88, 0.89, 0.89]],
  },
  "computer-security": {
    src: "/knowledge/orbit-photo-proof/computer-security.webp", crop: [.5, 0.53],
    mount: ["#5d3234", "#38242a", "#472b2f"], border: "#bc939363",
    label: "#e2c2b6", title: "#f3e7de", reflection: [[0.6, 0.55, 0.55], [0.88, 0.75, 0.67]],
  },
  "computer-graphics": {
    src: "/knowledge/orbit-photo-proof/computer-graphics.webp", crop: [.5, 0.46],
    mount: ["#2a4037", "#182d26", "#20362e"], border: "#94b2a35a",
    label: "#b4d3bc", title: "#e4eee4", reflection: [[0.39, 0.63, 0.5], [0.76, 0.91, 0.74]],
  },
  "cloud-computing-virtualization": {
    src: "/knowledge/orbit-photo-proof/cloud-computing-virtualization.webp", crop: [.5, 0.49],
    mount: ["#dce4e4", "#b7c5cb", "#cad5d7"], border: "#68798360",
    label: "#3d505a", title: "#273940", reflection: [[0.57, 0.67, 0.73], [0.9, 0.93, 0.93]],
  },
  "distributed-systems": {
    src: "/knowledge/orbit-photo-proof/distributed-systems.webp", crop: [.5, .31],
    mount: ["#3b464f", "#1e2930", "#26323b"], border: "#acb9be50",
    label: "#c2cfd3", title: "#edf0eb", reflection: [[.52,.63,.68], [.84,.88,.88]],
  },
  "artificial-intelligence": {
    src: "/knowledge/orbit-photo-proof/artificial-intelligence.webp", crop: [.5, .43],
    mount: ["#c3d7cf", "#a9bdb6", "#bccec5"], border: "#3d625b68",
    label: "#304a45", title: "#172c2b", reflection: [[.50,.73,.68], [.90,.95,.90]],
  },
  "computer-networks": {
    src: "/knowledge/orbit-photo-proof/computer-networks.webp", crop: [.5, .64],
    mount: ["#193944", "#102832", "#19313b"], border: "#91bdc451",
    label: "#aed1d6", title: "#e0ecee", reflection: [[.35,.63,.70], [.75,.90,.94]],
  },
  "software-engineering": {
    src: "/knowledge/orbit-photo-proof/software-engineering.webp", crop: [.5, .55],
    mount: ["#e4d9c6", "#cdbfaa", "#d9cfba"], border: "#74664d65",
    label: "#524b3f", title: "#302d28", reflection: [[.64,.67,.58], [.91,.85,.74]],
  },
};
