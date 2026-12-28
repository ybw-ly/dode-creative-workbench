export const examples={
 "lid": {
  "format": "scene.item/1",
  "name": "后铰掀盖 · 检修箱",
  "parts": [
   {
    "id": "carrier",
    "source": "chest",
    "name": "检修箱",
    "sec": "",
    "sub": "",
    "parent": "",
    "kind": "fixed",
    "axis": "Y",
    "min": -90,
    "max": 90,
    "value": 0,
    "origin": [
     0,
     0,
     0
    ],
    "p": [
     0,
     0.10329999774694443,
     0
    ],
    "rot": [
     0,
     0,
     0
    ],
    "s": [
     1,
     1,
     1
    ],
    "palette": {
     "bone": "bone",
     "steel": "slate"
    },
    "hide": false,
    "spread": [
     0,
     0,
     0
    ]
   },
   {
    "id": "active",
    "source": "block",
    "name": "上盖",
    "sec": "",
    "sub": "",
    "parent": "carrier",
    "kind": "hinge",
    "axis": "X",
    "min": -105,
    "max": 0,
    "value": -52.5,
    "origin": [
     0,
     -0.01378,
     -0.085624
    ],
    "p": [
     0,
     0.11728,
     -0.004176
    ],
    "rot": [
     0,
     0,
     0
    ],
    "s": [
     0.978,
     0.13,
     0.973
    ],
    "palette": {
     "bone": "teal"
    },
    "hide": false,
    "spread": [
     0,
     0,
     0
    ],
    "atScale": [
     1,
     1,
     1
    ],
    "touch": [
     0,
     0.1035,
     -0.08980000019073486
    ],
    "device": {
     "rig": "lid",
     "gauge": 1,
     "gap": 0,
     "off": false
    }
   }
  ],
  "poses": [
   {
    "name": "合盖",
    "values": {
     "active": {
      "value": 0,
      "p": [
       0,
       0.11728,
       -0.004176
      ],
      "rot": [
       0,
       0,
       0
      ],
      "s": [
       0.978,
       0.13,
       0.973
      ],
      "hide": false,
      "parent": "carrier",
      "kind": "hinge"
     }
    },
    "drive": "active",
    "custom": true,
    "recipe": "lid",
    "pic": "/kit/crate.png"
   },
   {
    "name": "半掀",
    "values": {
     "active": {
      "value": -52.5,
      "p": [
       0,
       0.11728,
       -0.004176
      ],
      "rot": [
       0,
       0,
       0
      ],
      "s": [
       0.978,
       0.13,
       0.973
      ],
      "hide": false,
      "parent": "carrier",
      "kind": "hinge"
     }
    },
    "drive": "active",
    "custom": true,
    "recipe": "lid",
    "pic": "/kit/crate.png"
   },
   {
    "name": "开盖",
    "values": {
     "active": {
      "value": -105,
      "p": [
       0,
       0.11728,
       -0.004176
      ],
      "rot": [
       0,
       0,
       0
      ],
      "s": [
       0.978,
       0.13,
       0.973
      ],
      "hide": false,
      "parent": "carrier",
      "kind": "hinge"
     }
    },
    "drive": "active",
    "custom": true,
    "recipe": "lid",
    "pic": "/kit/crate.png"
   }
  ],
  "kit": "",
  "pos": "半掀",
  "uid": "demo-lid",
  "starter": "lid"
 },
 "door": {
  "format": "scene.item/1",
  "name": "左铰开门 · 阀门柜",
  "parts": [
   {
    "id": "carrier",
    "source": "sleeve",
    "name": "阀门柜",
    "sec": "",
    "sub": "",
    "parent": "",
    "kind": "fixed",
    "axis": "Y",
    "min": -90,
    "max": 90,
    "value": 0,
    "origin": [
     0,
     0,
     0
    ],
    "p": [
     0,
     0.10679999738931656,
     0
    ],
    "rot": [
     0,
     0,
     0
    ],
    "s": [
     1,
     1,
     1
    ],
    "palette": {
     "bone": "bone",
     "steel": "slate"
    },
    "hide": false,
    "spread": [
     0,
     0,
     0
    ]
   },
   {
    "id": "active",
    "source": "block",
    "name": "左开柜门",
    "sec": "",
    "sub": "",
    "parent": "carrier",
    "kind": "hinge",
    "axis": "Y",
    "min": -105,
    "max": 0,
    "value": -52.5,
    "origin": [
     -0.142825,
     0,
     -0.01584
    ],
    "p": [
     -0.002975,
     0,
     0.10434
    ],
    "rot": [
     0,
     0,
     0
    ],
    "s": [
     0.985,
     0.963,
     0.18
    ],
    "palette": {
     "bone": "orange"
    },
    "hide": false,
    "spread": [
     0,
     0,
     0
    ],
    "atScale": [
     1,
     1,
     1
    ],
    "touch": [
     -0.14579999446868896,
     0,
     0.0885
    ],
    "device": {
     "rig": "door",
     "gauge": 1,
     "gap": 0,
     "off": false
    }
   }
  ],
  "poses": [
   {
    "name": "关门",
    "values": {
     "active": {
      "value": 0,
      "p": [
       -0.002975,
       0,
       0.10434
      ],
      "rot": [
       0,
       0,
       0
      ],
      "s": [
       0.985,
       0.963,
       0.18
      ],
      "hide": false,
      "parent": "carrier",
      "kind": "hinge"
     }
    },
    "drive": "active",
    "custom": true,
    "recipe": "door",
    "pic": "/kit/crate.png"
   },
   {
    "name": "半开",
    "values": {
     "active": {
      "value": -52.5,
      "p": [
       -0.002975,
       0,
       0.10434
      ],
      "rot": [
       0,
       0,
       0
      ],
      "s": [
       0.985,
       0.963,
       0.18
      ],
      "hide": false,
      "parent": "carrier",
      "kind": "hinge"
     }
    },
    "drive": "active",
    "custom": true,
    "recipe": "door",
    "pic": "/kit/crate.png"
   },
   {
    "name": "开门",
    "values": {
     "active": {
      "value": -105,
      "p": [
       -0.002975,
       0,
       0.10434
      ],
      "rot": [
       0,
       0,
       0
      ],
      "s": [
       0.985,
       0.963,
       0.18
      ],
      "hide": false,
      "parent": "carrier",
      "kind": "hinge"
     }
    },
    "drive": "active",
    "custom": true,
    "recipe": "door",
    "pic": "/kit/crate.png"
   }
  ],
  "kit": "",
  "pos": "半开",
  "uid": "demo-door",
  "starter": "door"
 },
 "drawer": {
  "format": "scene.item/1",
  "name": "前向抽拉 · 导轨座",
  "parts": [
   {
    "id": "carrier",
    "source": "sleeve",
    "name": "导轨座",
    "sec": "",
    "sub": "",
    "parent": "",
    "kind": "fixed",
    "axis": "Y",
    "min": -90,
    "max": 90,
    "value": 0,
    "origin": [
     0,
     0,
     0
    ],
    "p": [
     0,
     0.10679999738931656,
     0
    ],
    "rot": [
     0,
     0,
     0
    ],
    "s": [
     1,
     1,
     1
    ],
    "palette": {
     "bone": "bone",
     "steel": "slate"
    },
    "hide": false,
    "spread": [
     0,
     0,
     0
    ]
   },
   {
    "id": "active",
    "source": "tray",
    "name": "抽拉托盘",
    "sec": "",
    "sub": "",
    "parent": "carrier",
    "kind": "slide",
    "axis": "Z",
    "min": 0,
    "max": 12.2,
    "value": 6.1,
    "origin": [
     0,
     0.000114,
     0
    ],
    "p": [
     0,
     0.005462,
     0.012439
    ],
    "rot": [
     0,
     0,
     0
    ],
    "s": [
     0.864197,
     1.14,
     0.847
    ],
    "palette": {
     "bone": "slate"
    },
    "hide": false,
    "spread": [
     0,
     0,
     0
    ],
    "atScale": [
     1,
     1,
     1
    ],
    "touch": [
     0,
     -0.0345,
     0.0885
    ],
    "device": {
     "rig": "drawer",
     "gauge": 1,
     "gap": 0,
     "off": false,
     "pocket": true
    }
   }
  ],
  "poses": [
   {
    "name": "推回",
    "values": {
     "active": {
      "value": 0,
      "p": [
       0,
       0.005462,
       0.012439
      ],
      "rot": [
       0,
       0,
       0
      ],
      "s": [
       0.864197,
       1.14,
       0.847
      ],
      "hide": false,
      "parent": "carrier",
      "kind": "slide"
     }
    },
    "drive": "active",
    "custom": true,
    "recipe": "drawer",
    "pic": "/kit/crate.png"
   },
   {
    "name": "拉出一半",
    "values": {
     "active": {
      "value": 6.1,
      "p": [
       0,
       0.005462,
       0.012439
      ],
      "rot": [
       0,
       0,
       0
      ],
      "s": [
       0.864197,
       1.14,
       0.847
      ],
      "hide": false,
      "parent": "carrier",
      "kind": "slide"
     }
    },
    "drive": "active",
    "custom": true,
    "recipe": "drawer",
    "pic": "/kit/crate.png"
   },
   {
    "name": "拉出",
    "values": {
     "active": {
      "value": 12.2,
      "p": [
       0,
       0.005462,
       0.012439
      ],
      "rot": [
       0,
       0,
       0
      ],
      "s": [
       0.864197,
       1.14,
       0.847
      ],
      "hide": false,
      "parent": "carrier",
      "kind": "slide"
     }
    },
    "drive": "active",
    "custom": true,
    "recipe": "drawer",
    "pic": "/kit/crate.png"
   }
  ],
  "kit": "",
  "pos": "拉出一半",
  "uid": "demo-drawer",
  "starter": "drawer"
 },
 "lift": {
  "format": "scene.item/1",
  "name": "同轴伸缩 · 升降柱",
  "parts": [
   {
    "id": "carrier",
    "source": "tube",
    "name": "升降柱",
    "sec": "",
    "sub": "",
    "parent": "",
    "kind": "fixed",
    "axis": "Y",
    "min": -90,
    "max": 90,
    "value": 0,
    "origin": [
     0,
     0,
     0
    ],
    "p": [
     0,
     0.15000000596046448,
     0
    ],
    "rot": [
     0,
     0,
     0
    ],
    "s": [
     1,
     1,
     1
    ],
    "palette": {
     "bone": "bone",
     "steel": "slate"
    },
    "hide": false,
    "spread": [
     0,
     0,
     0
    ]
   },
   {
    "id": "active",
    "source": "disc",
    "name": "升降台",
    "sec": "",
    "sub": "",
    "parent": "carrier",
    "kind": "slide",
    "axis": "Y",
    "min": 0,
    "max": 19,
    "value": 9.5,
    "origin": [
     0,
     0,
     0
    ],
    "p": [
     0,
     0.166,
     0
    ],
    "rot": [
     0,
     0,
     0
    ],
    "s": [
     1.03,
     1,
     1.03
    ],
    "palette": {
     "teal": "orange"
    },
    "hide": false,
    "spread": [
     0,
     0,
     0
    ],
    "atScale": [
     1,
     1,
     1
    ],
    "touch": [
     0,
     0.15,
     0
    ],
    "device": {
     "rig": "lift",
     "gauge": 1,
     "gap": 0,
     "off": false
    }
   }
  ],
  "poses": [
   {
    "name": "收起",
    "values": {
     "active": {
      "value": 0,
      "p": [
       0,
       0.166,
       0
      ],
      "rot": [
       0,
       0,
       0
      ],
      "s": [
       1.03,
       1,
       1.03
      ],
      "hide": false,
      "parent": "carrier",
      "kind": "slide"
     }
    },
    "drive": "active",
    "custom": true,
    "recipe": "lift",
    "pic": "/kit/crate.png"
   },
   {
    "name": "半升",
    "values": {
     "active": {
      "value": 9.5,
      "p": [
       0,
       0.166,
       0
      ],
      "rot": [
       0,
       0,
       0
      ],
      "s": [
       1.03,
       1,
       1.03
      ],
      "hide": false,
      "parent": "carrier",
      "kind": "slide"
     }
    },
    "drive": "active",
    "custom": true,
    "recipe": "lift",
    "pic": "/kit/crate.png"
   },
   {
    "name": "升起",
    "values": {
     "active": {
      "value": 19,
      "p": [
       0,
       0.166,
       0
      ],
      "rot": [
       0,
       0,
       0
      ],
      "s": [
       1.03,
       1,
       1.03
      ],
      "hide": false,
      "parent": "carrier",
      "kind": "slide"
     }
    },
    "drive": "active",
    "custom": true,
    "recipe": "lift",
    "pic": "/kit/crate.png"
   }
  ],
  "kit": "",
  "pos": "半升",
  "uid": "demo-lift",
  "starter": "lift"
 },
 "flap": {
  "format": "scene.item/1",
  "name": "下翻踏板 · 舱门",
  "parts": [
   {
    "id": "carrier",
    "source": "sleeve",
    "name": "舱门",
    "sec": "",
    "sub": "",
    "parent": "",
    "kind": "fixed",
    "axis": "Y",
    "min": -90,
    "max": 90,
    "value": 0,
    "origin": [
     0,
     0,
     0
    ],
    "p": [
     0,
     0.10679999738931656,
     0
    ],
    "rot": [
     0,
     0,
     0
    ],
    "s": [
     1,
     1,
     1
    ],
    "palette": {
     "bone": "teal",
     "steel": "slate"
    },
    "hide": false,
    "spread": [
     0,
     0,
     0
    ]
   },
   {
    "id": "active",
    "source": "block",
    "name": "下翻踏板",
    "sec": "",
    "sub": "",
    "parent": "carrier",
    "kind": "hinge",
    "axis": "X",
    "min": 0,
    "max": 90,
    "value": 45,
    "origin": [
     0,
     -0.085436,
     -0.01188
    ],
    "p": [
     0,
     -0.021364,
     0.10038
    ],
    "rot": [
     0,
     0,
     0
    ],
    "s": [
     0.835,
     0.806,
     0.135
    ],
    "palette": {
     "bone": "steel"
    },
    "hide": false,
    "spread": [
     0,
     0,
     0
    ],
    "atScale": [
     1,
     1,
     1
    ],
    "touch": [
     0,
     -0.10679999738931656,
     0.0885
    ],
    "device": {
     "rig": "flap",
     "gauge": 1,
     "gap": 0,
     "off": false
    }
   }
  ],
  "poses": [
   {
    "name": "竖收",
    "values": {
     "active": {
      "value": 0,
      "p": [
       0,
       -0.021364,
       0.10038
      ],
      "rot": [
       0,
       0,
       0
      ],
      "s": [
       0.835,
       0.806,
       0.135
      ],
      "hide": false,
      "parent": "carrier",
      "kind": "hinge"
     }
    },
    "drive": "active",
    "custom": true,
    "recipe": "flap",
    "pic": "/kit/crate.png"
   },
   {
    "name": "半放",
    "values": {
     "active": {
      "value": 45,
      "p": [
       0,
       -0.021364,
       0.10038
      ],
      "rot": [
       0,
       0,
       0
      ],
      "s": [
       0.835,
       0.806,
       0.135
      ],
      "hide": false,
      "parent": "carrier",
      "kind": "hinge"
     }
    },
    "drive": "active",
    "custom": true,
    "recipe": "flap",
    "pic": "/kit/crate.png"
   },
   {
    "name": "放平",
    "values": {
     "active": {
      "value": 90,
      "p": [
       0,
       -0.021364,
       0.10038
      ],
      "rot": [
       0,
       0,
       0
      ],
      "s": [
       0.835,
       0.806,
       0.135
      ],
      "hide": false,
      "parent": "carrier",
      "kind": "hinge"
     }
    },
    "drive": "active",
    "custom": true,
    "recipe": "flap",
    "pic": "/kit/crate.png"
   }
  ],
  "kit": "",
  "pos": "半放",
  "uid": "demo-flap",
  "starter": "flap"
 },
 "wing": {
  "format": "scene.item/1",
  "name": "右侧折翼 · 机箱",
  "parts": [
   {
    "id": "carrier",
    "source": "sleeve",
    "name": "机箱",
    "sec": "",
    "sub": "",
    "parent": "",
    "kind": "fixed",
    "axis": "Y",
    "min": -90,
    "max": 90,
    "value": 0,
    "origin": [
     0,
     0,
     0
    ],
    "p": [
     0,
     0.10679999738931656,
     0
    ],
    "rot": [
     0,
     0,
     0
    ],
    "s": [
     1,
     1,
     1
    ],
    "palette": {
     "bone": "bone",
     "steel": "slate"
    },
    "hide": false,
    "spread": [
     0,
     0,
     0
    ]
   },
   {
    "id": "active",
    "source": "block",
    "name": "侧翼",
    "sec": "",
    "sub": "",
    "parent": "carrier",
    "kind": "hinge",
    "axis": "Z",
    "min": 0,
    "max": 90,
    "value": 45,
    "origin": [
     -0.11513,
     0.01484,
     0
    ],
    "p": [
     0.26093,
     0.09196,
     0.0001
    ],
    "rot": [
     0,
     0,
     0
    ],
    "s": [
     0.794,
     0.14,
     0.853
    ],
    "palette": {
     "bone": "teal"
    },
    "hide": false,
    "spread": [
     0,
     0,
     0
    ],
    "atScale": [
     1,
     1,
     1
    ],
    "touch": [
     0.1458,
     0.10679999738931656,
     0.0001
    ],
    "device": {
     "rig": "wing",
     "gauge": 1,
     "gap": 0,
     "off": false
    }
   }
  ],
  "poses": [
   {
    "name": "平展",
    "values": {
     "active": {
      "value": 0,
      "p": [
       0.26093,
       0.09196,
       0.0001
      ],
      "rot": [
       0,
       0,
       0
      ],
      "s": [
       0.794,
       0.14,
       0.853
      ],
      "hide": false,
      "parent": "carrier",
      "kind": "hinge"
     }
    },
    "drive": "active",
    "custom": true,
    "recipe": "wing",
    "pic": "/kit/crate.png"
   },
   {
    "name": "半折",
    "values": {
     "active": {
      "value": 45,
      "p": [
       0.26093,
       0.09196,
       0.0001
      ],
      "rot": [
       0,
       0,
       0
      ],
      "s": [
       0.794,
       0.14,
       0.853
      ],
      "hide": false,
      "parent": "carrier",
      "kind": "hinge"
     }
    },
    "drive": "active",
    "custom": true,
    "recipe": "wing",
    "pic": "/kit/crate.png"
   },
   {
    "name": "折起",
    "values": {
     "active": {
      "value": 90,
      "p": [
       0.26093,
       0.09196,
       0.0001
      ],
      "rot": [
       0,
       0,
       0
      ],
      "s": [
       0.794,
       0.14,
       0.853
      ],
      "hide": false,
      "parent": "carrier",
      "kind": "hinge"
     }
    },
    "drive": "active",
    "custom": true,
    "recipe": "wing",
    "pic": "/kit/crate.png"
   }
  ],
  "kit": "",
  "pos": "半折",
  "uid": "demo-wing",
  "starter": "wing"
 }
}
