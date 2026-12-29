export default {
  "revision": 8,
  "demos": [
    {
      "label": "一颗棋子的气",
      "steps": [
        {
          "text": "先看棋盘中央的一颗黑棋。它的气在哪里？",
          "positionRef": "p-4cac7764-7438-4c66-8bc5-860fc6fd791a",
          "sgfFiles": {
            "9": "go-position-4ec96c7f445789d13085452628fa12934760f496ada00ceb193fc9b3b78988a4.sgf",
            "13": "go-position-de778bff84ff941adbe5adfecd13356766b41adeb9892dd07c35e368b8601a5c.sgf",
            "19": "go-position-08b09d1b3c948183588278d6392bb1e91448e5b911077b58ad1ce8f341079c8b.sgf"
          }
        },
        {
          "highlight": true,
          "diagonals": true,
          "text": "上下左右紧挨着的空交叉点是气。这颗黑棋有四口气，斜着的点不算。",
          "positionRef": "p-fcff4f0e-771e-499b-9d7a-3087cc36c772",
          "sgfFiles": {
            "9": "go-position-63a8e19bd54f4ae18a03d349585fbcf4905461fd7c19fe37138e0400a4227fb9.sgf",
            "13": "go-position-f773d94c91412b8b7ecc4de87604b89f7572975049b764aceea447a771763f8c.sgf",
            "19": "go-position-eb60aff78872c84f1fa667675d4c698f65697aab9d6fe235aea263df8379a1fc.sgf"
          }
        }
      ]
    },
    {
      "label": "边与角",
      "steps": [
        {
          "edge": true,
          "highlight": true,
          "text": "在棋盘边上，棋盘外面没有交叉点，所以这颗黑棋有三口气。",
          "positionRef": "p-e863ba77-3e4a-45e3-a4d0-ea1d927a2161",
          "sgfFiles": {
            "9": "go-position-032a63bf6e0e6d240f81f1b4a7a3c23077800ed197a7165374adc4cb2c8c48da.sgf",
            "13": "go-position-a9589e0e2be1faa3c071d9bef43c5dab349fc61a0b6d0ecc413272333c5f1532.sgf",
            "19": "go-position-159abd1dc5277366e8406b9797bb692b4811dba4329a966aeffbc0a721537de6.sgf"
          }
        },
        {
          "corner": true,
          "highlight": true,
          "text": "在棋盘角上，这颗黑棋只有两口气。",
          "positionRef": "p-3bb30432-0442-45b2-b3fe-48af680b77ec",
          "sgfFiles": {
            "9": "go-position-e0a3955d3a35d55ba765cb31c99ebd2fe7520d2a57d8c12b8fbc388318206c02.sgf",
            "13": "go-position-5b78fb6890dcc4970f5b2467941fcf235c430d82381f2de551837886375db9ac.sgf",
            "19": "go-position-98ca213f63dcaeb45a0566e7acd33a395df3705d39f985bb737d97d2bee5b9f5.sgf"
          }
        }
      ]
    },
    {
      "label": "连接与共同气",
      "steps": [
        {
          "highlight": true,
          "text": "先看一颗黑棋的气。",
          "positionRef": "p-f766750b-8688-4b9b-8abd-5f77d2fa289b",
          "sgfFiles": {
            "9": "go-position-964a3a3a7af4843a09e20b7e67d01823b8bc8ed02d48e4e6601cc2410bd316f7.sgf",
            "13": "go-position-7d1d1b926168c82f8b895eccd260ed3a42f1294dbea57260782b2047a47e8363.sgf",
            "19": "go-position-d21d12d5c02bc0d4d551fdfd546d2bafc4d2f0ea547e41910dc3f5935ccf7cf8.sgf"
          }
        },
        {
          "highlight": true,
          "text": "另一颗黑棋和它紧挨着，连在一起的棋也叫棋串。它们共同拥有六口气。",
          "positionRef": "p-188b82d4-7c2f-44e8-8e9b-f73331a1fe66",
          "sgfFiles": {
            "9": "go-position-eaf8976801903f2a752f50269a5cacd5d9917c2e6210e6b8a691f1a05c816ced.sgf",
            "13": "go-position-21b13d7c6f2d0072f9cb7d7c85777084ccb180fd1517c0e537312c4c550d838c.sgf",
            "19": "go-position-ebea06ad9b62e66162bf116ea023883fabe635ebd8f7d5fcca9a9b13542ce0b1.sgf"
          }
        },
        {
          "highlight": true,
          "emphasizeSharedLiberties": true,
          "text": "再连上一颗黑棋。一个空点即使挨着两颗棋子，也只算一口气。",
          "positionRef": "p-f907215e-8276-41b0-9dac-30621e926195",
          "sgfFiles": {
            "9": "go-position-5a2f8340c162951272495d2657f32a58ce883c85ac071ab55822060d441f56d1.sgf",
            "13": "go-position-bb66cfb098d3b9759ba689de5beeee621c5888435466d65150c9bddd470d1e0c.sgf",
            "19": "go-position-0c4db19412f85679fed7b0da0faa6235a215f37e165e049b79ff0f9c60a47414.sgf"
          }
        }
      ]
    },
    {
      "label": "斜着不相连",
      "steps": [
        {
          "highlight": true,
          "text": "这两颗黑棋只在斜方向相邻，没有直接连在一起。圈出的是其中一颗棋子。",
          "positionRef": "p-5e51c431-e158-44b4-b0c4-2d8fd79dff97",
          "sgfFiles": {
            "9": "go-position-96ac19acf15ed7eec0476ff8f8bc255863ba8f78d21a3722a8f60fe474740bbf.sgf",
            "13": "go-position-04595d7889bf7bee0ada5f61344f3bb19f26f76c1d97cd78ad4312a8176ec6f1.sgf",
            "19": "go-position-f9c6f5d3463cb2f6a54671d6994fae0785a8ee66b4f5e0a788c7e93261dbbc44.sgf"
          }
        },
        {
          "highlight": true,
          "text": "中间补上一颗黑棋后，它们上下左右连在一起。",
          "positionRef": "p-d93352f9-83b7-4737-ab84-60f5ab1395ba",
          "sgfFiles": {
            "9": "go-position-dbf1568de0193c179766f3018686c3e30b46a67f8c623f8734bdaa08396e2ab4.sgf",
            "13": "go-position-ee018a3041907e603d36b310cc26c830f19fc50d2208b7a6b25e1a6bf63500e8.sgf",
            "19": "go-position-ba65597735ab181e4b5f49fec19a03832e52be4053177776e7e133c34e6d2643.sgf"
          }
        }
      ]
    },
    {
      "label": "对方占住气",
      "steps": [
        {
          "highlight": true,
          "text": "先数一数，黑棋有四口气。",
          "positionRef": "p-532a3e2e-48fe-4a64-a497-c6267f9ed1bc",
          "sgfFiles": {
            "9": "go-position-de58a0b4d4ae81f369f71208f1a93f7a3d8c2a2d89bb1846ed035e4766955347.sgf",
            "13": "go-position-a53cb23a9c0876a90f0d10273c500caae8cf7e8e07ed6bfb56669c570e789884.sgf",
            "19": "go-position-0c16580aaa16e35be9f669391e00372a9179747197f8d89d16a96456d21d893a.sgf"
          }
        },
        {
          "highlight": true,
          "text": "白棋占住其中一个点后，那个点不再是空点，黑棋还剩三口气。",
          "positionRef": "p-9882bcf4-6324-4521-84eb-be39b84535a1",
          "sgfFiles": {
            "9": "go-position-4710c6273295bade64efab617169925b08867af7430988b8157c842a46f8227d.sgf",
            "13": "go-position-5ea6e8b20f75f58ae1cc221881b1547d6ce8d8ff0a2674d46e5a8211f9c05039.sgf",
            "19": "go-position-614e19e8fc20de272cebb04445e4570d2e6eaa6b726bc41cf4a88e26e36c1f9e.sgf"
          }
        }
      ]
    }
  ],
  "practices": [
    {
      "label": "中央找气",
      "hint": "只找黑棋上下左右相邻的空点，白棋占住的点不算。",
      "examples": [
        {
          "label": "例子一",
          "number": 1,
          "positionRef": "p-c6753652-63c8-400d-bd0c-25b8e28a0a3e",
          "sgfFiles": {
            "9": "go-position-2c65f68aa121e35b8b735dc630e136f114885559c4c41657a1a8a7b28ebdf9c3.sgf",
            "13": "go-position-af990e4214d7392f0ddaa2f11b2df4d7988cd72a1caebc8f613d7fb163d263be.sgf",
            "19": "go-position-14ce06a0f163b87770f376124c7b403345b831d1f44c1f8cad75408cae69cf27.sgf"
          }
        },
        {
          "label": "例子 2",
          "number": 2,
          "anchor": "",
          "positionRef": "p-ad881625-3a50-468d-bc09-f0cc87941d9b",
          "sgfFiles": {
            "9": "go-position-584cd4fa77b12251c2f0119b6b5f7399bcd671d14f0e383129d835b16575426f.sgf",
            "13": "go-position-2ed8a93e6dd9ebefbb51866ef846891dee182444a91ec57ff8a5ded7cb84dae5.sgf",
            "19": "go-position-6ba77017cfa084fc128a5cfa1519a0fbdf6770938d5e0275c3f6612611271971.sgf"
          }
        },
        {
          "label": "例子 3",
          "number": 3,
          "anchor": "",
          "positionRef": "p-7e41f722-6c27-4828-a0d6-496de4096e67",
          "sgfFiles": {
            "9": "go-position-474853ed35a83b061968f78443d0f48ce63d0074fc6abb4e08fc8d570625d2c1.sgf",
            "13": "go-position-6fd412d56a1b3a7c5625992854da5ebbc964dd3da20461c66b134dc2b1b74a42.sgf",
            "19": "go-position-702de5a5f0cddfc636f69577b64edae9a57568261dcfd13b983d46e8a11dcd7a.sgf"
          }
        },
        {
          "label": "例子 4",
          "number": 4,
          "anchor": "",
          "positionRef": "p-27b22213-7f36-43b1-8daa-e899bf031d9a",
          "sgfFiles": {
            "9": "go-position-985c9ad26a94602b05dda70d8da6091aea31e49d3325b1d5f7a126735808cfff.sgf",
            "13": "go-position-e1fe9ad8180d8afdaf5922a653fd7dc0a12dd1bdc94e3141d6e50e8f1cf0ce5d.sgf",
            "19": "go-position-50d780a717aa68696a3e5d0fcbfda83f4642adcd91210f81b615e2963323fd78.sgf"
          }
        }
      ]
    },
    {
      "label": "角上找气",
      "hint": "棋盘外面没有交叉点，只看棋盘内。",
      "examples": [
        {
          "label": "例子一",
          "number": 1,
          "positionRef": "p-71ef98a7-30d5-49e9-9e73-28ca64d92d68",
          "corner": true,
          "sgfFiles": {
            "9": "go-position-1aec986c15b45419a29d43f7cd46535f13138072868e52683ed8f32297448617.sgf",
            "13": "go-position-fd43cfed79fcc4b43df6a9d5543499d2f1e5308fc2e5ed5cfb33063ca12bbe37.sgf",
            "19": "go-position-fd9179e61f61e536bce026109fec789f16fab8f5765a27f5d308021ddb1d2f21.sgf"
          }
        },
        {
          "label": "例子 2",
          "number": 2,
          "anchor": "top-left",
          "pendingTargets": [
            13,
            19
          ],
          "positionRef": "p-5a640597-efe2-47fc-96bb-516bb977cb61",
          "targets": {
            "9": [
              8,
              0
            ]
          },
          "explanations": {
            "9": "A1 和 B1 的黑棋紧挨着，连在一起。A2、B2 和 C1 是它们的气，共有三口气；棋盘外不算气。"
          },
          "sgfFiles": {
            "9": "go-position-1fa35e9c0ded350eff1be200147824155c161b6afb6647443592bd02561f7470.sgf",
            "13": "go-position-6bea6547642146cdc6952a77e94f1bfb8d4f4565356d625943e98243b963ef71.sgf",
            "19": "go-position-4f82e2ad7a1e2c99f23cea35718cf5d3b3e316eb09e377ae88e0af8af08258c8.sgf"
          }
        },
        {
          "label": "例子 3",
          "number": 3,
          "anchor": "top-left",
          "pendingTargets": [
            13,
            19
          ],
          "positionRef": "p-5f36c237-4b3a-462b-b6bc-623863b05fbe",
          "targets": {
            "9": [
              8,
              8
            ]
          },
          "explanations": {
            "9": "J1、H1 和 J2 的黑棋连在一起。G1、H2 和 J3 是它们的气，共有三口气；相邻的空点不要重复计算。"
          },
          "sgfFiles": {
            "9": "go-position-553d3d2813917e588c1577376748ff73c61460fb4e5163b45f24e916bf59f707.sgf",
            "13": "go-position-ff60968d7442e4decd1dc73ddb7d6e7acdba74cc95f16414bf9d0c8e6147385a.sgf",
            "19": "go-position-1f5ad4cb8994c935cc8e3d9b0e0f9eef25c37adae1382e87109f7009ada62c5b.sgf"
          }
        }
      ]
    },
    {
      "label": "边上找气",
      "hint": "沿棋盘边找相连黑棋旁边的空点。白棋占住的交叉点不算气，棋盘外也没有交叉点。",
      "examples": [
        {
          "label": "例子一：边中单子",
          "anchor": "top",
          "positionRef": "p-35f3c210-d31c-4fee-9182-2c8689c9020f",
          "sgfFiles": {
            "9": "go-position-d38b058bac6bdd0579a0995de601e6e6ff4d338ef968a394c27db8865fe44e31.sgf",
            "13": "go-position-25f62e24f14ad3e4fcf3447adeea16d75f679e7fdcca335be7dac9467a1bb30d.sgf",
            "19": "go-position-996994a4d02ae117ed4b3f4433ff39004d7413087bc7f2e0e2edb24255e3985d.sgf"
          }
        },
        {
          "label": "例子二：边上双子棋串",
          "anchor": "top",
          "positionRef": "p-9106f1dd-fe97-4ac9-be25-723fccc6a66a",
          "sgfFiles": {
            "9": "go-position-2517ded0c9c4048b1c4850230668ae11c6db9d424f4d5b1cf7a729e7f610303f.sgf",
            "13": "go-position-95ca1dfa8ed5db88953d8b100d7cac73ef17373aea77839451e592ecfebb45d4.sgf",
            "19": "go-position-12725589573029c5ca7ea94be2b18f1eca97c4d2d3b4490da3c19c8ed81443e9.sgf"
          }
        },
        {
          "label": "例子三：角上弯曲三子",
          "anchor": "top-left",
          "positionRef": "p-697a7d2f-9c10-4379-827a-f1d4cd1c5427",
          "sgfFiles": {
            "9": "go-position-4a183d8b6edcd48fd899f4673a802d00af8ea0a2c81bbb2b01819a83c42a7f9c.sgf",
            "13": "go-position-5cb49ce854984324b229890005a591adf77443f7268ab3a2e75ee735be08d1d0.sgf",
            "19": "go-position-399953e7f4ddf80f2dfdff734c866600ec10458012ac715a288f6aa5ac446521.sgf"
          }
        },
        {
          "label": "例子四：边沿曲折棋串，白棋挤气",
          "anchor": "top",
          "positionRef": "p-54ad09b3-656c-40f9-9ebf-38bb9ef36ee7",
          "sgfFiles": {
            "9": "go-position-1c73b16d2113661b312b67691a87e70961f3c4448a7ecb4ad067fafc951fc320.sgf",
            "13": "go-position-ba87798812b19436fd54ab15ad714bbcea91d9d59977f2f9b69a2240f5c1015a.sgf",
            "19": "go-position-1eeb54348ccf91213fbf389346d771bc092a79a0b0139f978d883904e49d0b4e.sgf"
          }
        },
        {
          "label": "例子五：角边弯钩棋串，白棋紧逼",
          "anchor": "top-left",
          "positionRef": "p-13e8050d-10c4-4161-999a-6b1ea4e2c6ba",
          "sgfFiles": {
            "9": "go-position-6ee7975f2f67ed911f6b598519ce2859ca3c353f0d59a1a9f0a86a99805634ba.sgf",
            "13": "go-position-38305fe87c96aa81f093397322ccbcf800aefafcded4c68867164382bc8db56c.sgf",
            "19": "go-position-f4afa083dc31717bac3b2890af96df1a86feae458850306849c32ee96b5cc075.sgf"
          }
        }
      ]
    },
    {
      "label": "棋串找气",
      "hint": "先看清连在一起的黑棋，再找它们周围的空点。白棋占住的点不算气，同一个空点只算一次。",
      "examples": [
        {
          "label": "例子一：并排双子",
          "positionRef": "p-b21527b0-62b1-4241-9ab5-a1cb10295a7a",
          "sgfFiles": {
            "9": "go-position-fd7d2e97d143bd25e4a30ae69c0bb111059f55eaa2de56ed1ca6914af12b29b2.sgf",
            "13": "go-position-a1c7a7fbd3576eee8da668ca8f0a218828bc2a5098aa16af31b22624dfb7df7a.sgf",
            "19": "go-position-0521d004e152ae6e39894b5d15df754af2397a4943f3bf864501a21857468781.sgf"
          }
        },
        {
          "label": "例子二：弯曲三子",
          "positionRef": "p-61d56afb-d08c-4640-aa65-12fd61497ff7",
          "sgfFiles": {
            "9": "go-position-db32b196a021c242b0a873738e29f81955b8e38c66c1c4e324d1f3bd4e9b1586.sgf",
            "13": "go-position-01c758df02b93b7e6d904461594aa7174611a04a3b4f43ce6baf605f329b5f76.sgf",
            "19": "go-position-18a083c5d18beacd35473e5f05676fa0a377013a08e4e5e119a7804b15e49543.sgf"
          }
        },
        {
          "label": "例子三：横向四子",
          "positionRef": "p-2fe7667d-1bf8-4beb-8b72-4728701d3b31",
          "sgfFiles": {
            "9": "go-position-a17910ea94bb0241e42e206a0d717cd85e0be69775a50d94df5bb7d7eca230b7.sgf",
            "13": "go-position-420430c71d2ca0d195a5bc3fcd5d22371212790778a4429eb426908c133da25c.sgf",
            "19": "go-position-71f864357ce5692a422f5585e56ddc155823e28c1372c499e08bfc85098cbce8.sgf"
          }
        },
        {
          "label": "例子四：十字形棋串，白棋挡住外气",
          "positionRef": "p-d252522c-c7e3-4043-83ee-997021586a0e",
          "sgfFiles": {
            "9": "go-position-26896c59ea55323df8a7177abc08d5e26cd31e056a5f9a0bca09ec06514ae27c.sgf",
            "13": "go-position-137b38abc9a054b992a326f0d5ba28edcba80f557da6b40b436fcc843b7703fc.sgf",
            "19": "go-position-24849cae9e9fb1b1a79f8671eecb3f17a81f87b4839e83e3a3574fa2c8a8bd15.sgf"
          }
        },
        {
          "label": "例子五：错位折线五子，白棋夹击",
          "positionRef": "p-26ac59a8-53c2-431f-a30d-fad0ff0cc39d",
          "sgfFiles": {
            "9": "go-position-6a08424e2f84d80bdd9fc50e7f0168b736fc0881272a284105810f612164c5dc.sgf",
            "13": "go-position-92a8086b253fee1927fe0a881e6292a228983067c03916ece953483070932c45.sgf",
            "19": "go-position-2e7ccc2d33a3a19a56a49b6c55a60cb53ae468ee26360b18cd279df13594cd04.sgf"
          }
        }
      ]
    }
  ],
  "format": "sgf-positions-v2"
};
