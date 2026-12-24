export default {
  "revision": 10,
  "demos": [
    {
      "label": "虎口",
      "steps": [
        {
          "label": "观察三处",
          "text": "观察三个圈出的空点：它们分别位于盘中、边上和角上，周围的黑棋形成了虎口。",
          "turn": "W",
          "positionRef": "p-1d608923-7e41-4112-b45c-fe7643018f8e",
          "sgfFiles": {
            "9": "go-position-502d2de0231a5f48d0f6c41f388467505b03b61ec675bc74f0573b7f7370bbfc.sgf",
            "13": "go-position-3e42d0d5961c97e5552f3cee7f30180f3272bf6f59f9327fe91cb5f62222cb8d.sgf",
            "19": "go-position-4f4ef481b34381642e2aaebb9daa0b78abc2bebf23239f842c5fad8d44e3447f.sgf"
          }
        },
        {
          "label": "盘中",
          "text": "盘中这个空点，三个方向有黑棋，像张开的虎口。还有一个方向是空的。",
          "positionRef": "p-9991cdac-f478-4f13-83a7-17f9223c6f37",
          "sgfFiles": {
            "9": "go-position-4633c54f1af3265b6459be674c2bea593781df8547fec032c68fc2a4f26b5fbd.sgf",
            "13": "go-position-2d80be422356d6bef5404657f2f4caac0f2fe00ffd6ca1dadcbabd72379eea39.sgf",
            "19": "go-position-1f5f0d950aeabd622a9268ea589b39809a351be79e3ee7ab4f475ebb4806df2d.sgf"
          }
        },
        {
          "label": "白棋落入虎口",
          "text": "白棋落入盘中的虎口后，只剩一口气。这个例子中白棋可以落子，但马上就被打吃了。",
          "positionRef": "p-e1e86c4f-6753-4259-b96b-2da35bc4864b",
          "sgfFiles": {
            "9": "go-position-95636bc6455fc10c214b3af1ddcda6d66ae8b75b704ff6be493b728284268597.sgf",
            "13": "go-position-658890e89393a7e32cff337881f27bdc52246b0972f41318638c46979576efaf.sgf",
            "19": "go-position-8ff791fcc09e765088c49d8b9e14ca31d510123e6b94d3abfda9356f6a379ebd.sgf"
          }
        },
        {
          "label": "黑棋提子",
          "text": "黑棋占住白棋最后一口气，提走白棋。这就是落入虎口可能遇到的危险。",
          "positionRef": "p-c1628c35-add9-4e03-b263-4e716036e752",
          "sgfFiles": {
            "9": "go-position-e3d200f53397a3f2dfcc60dbc927ec2057d5dd45d0bc4a643b9ca99a6186becb.sgf",
            "13": "go-position-b30daf38592d50c4e587a2b8b48160cd4358b0950f699430467de8290a5de125.sgf",
            "19": "go-position-33c9bb00e62c4756e77f5f74672515fe24370f1e5c40c20b8cc29c2241ba01d1.sgf"
          }
        },
        {
          "label": "边上",
          "text": "回到原来的局面。边上的虎口有两颗黑棋，棋盘外不是交叉点；这个空点还有一个方向是空的。",
          "positionRef": "p-741d86e4-38e6-4b52-9d8f-c49a5d015353",
          "sgfFiles": {
            "9": "go-position-5e58a8d3e9e95c52c512d06e5499b55a54f3b1359a62f9517f50b42285d63fcd.sgf",
            "13": "go-position-a2856101dcf045eb2c1f5a455a95d9bc30056c26dbff0a89f3e55e4094a0535e.sgf",
            "19": "go-position-94d8094472ad9fe2e29e728289d90242c76693068532878426a7b9ce7e22d048.sgf"
          }
        },
        {
          "label": "角上",
          "text": "角上的虎口有一颗黑棋，棋盘外不是交叉点；这个空点还有一个方向是空的。这三个虎口中白棋落入后都只剩一口气，但都不是禁入点。",
          "positionRef": "p-19074e92-a944-484b-a146-d7089d3e9a52",
          "sgfFiles": {
            "9": "go-position-2dca23b09c30d23d0085b32dc6aa58fd06108fee3db409abd494b2f494d8ed63.sgf",
            "13": "go-position-746d0883699291b5dad7f6c03928899174a919a3e5ed8f735ef884434826832e.sgf",
            "19": "go-position-304a3b25c5d70ec9e18d85faff8e8c7b02c33fa78215666d1bb0f8a85461fcf5.sgf"
          }
        }
      ]
    },
    {
      "label": "禁入点",
      "steps": [
        {
          "label": "观察三处",
          "text": "再看盘中、边上和角上的三个空点。黑棋围住了它们，轮到白方，想一想白棋能不能落进去。",
          "turn": "W",
          "positionRef": "p-55447703-79be-470b-bea8-4e0f120ba4a1",
          "sgfFiles": {
            "9": "go-position-ef531d7e29a2e54160a10fe5c3c46db34f43c2815e565fabd080483adfcddef3.sgf",
            "13": "go-position-d6808ee17207869c873e513d6f925b6e1f31deaccca5b3dcc03153459bed648a.sgf",
            "19": "go-position-e02443ee3a3759d8e62aec63fbff3993af20a997c753661e9feef066b7fbd52f.sgf"
          }
        },
        {
          "label": "盘中",
          "text": "盘中空点的四个相邻交叉点都有黑棋。白棋落下没有气，也不能提走黑棋，因此这里是白方的禁入点。",
          "positionRef": "p-3a3bb77a-fd3a-4efb-9596-52e9c790df10",
          "sgfFiles": {
            "9": "go-position-7923e7d740731bcae799234cdbc3d981695a30f0083c6549120fab2da80d22ea.sgf",
            "13": "go-position-7d7b63bbe511c9da9bbbf78018e2b038fe497acdef3890b19500d9dceb2495e7.sgf",
            "19": "go-position-02abe42498fecfd9f8a50dd5659488d0384544aa30cfa2d76342dfbbe2655aaa.sgf"
          }
        },
        {
          "label": "边上",
          "text": "边上空点的三个相邻交叉点都有黑棋，棋盘外没有气。白棋落下无气，也不能提子，因此这里是白方的禁入点。",
          "positionRef": "p-08156623-47f5-40d1-90e8-09c27cc34fd5",
          "sgfFiles": {
            "9": "go-position-b9732c1b2a5d685fa67cc98779a5ffd40075f5a9f94079ac6de06b12c7696ebf.sgf",
            "13": "go-position-b48117e205aa961da0620f0e0042b0a9552fbf657b8dcf550bf9fdaf24ee5308.sgf",
            "19": "go-position-994d4c9add3c44da779324199385f9427cae07832db1220946fabb6e8fcf431f.sgf"
          }
        },
        {
          "label": "角上",
          "text": "角上空点的两个相邻交叉点都有黑棋，棋盘外没有气。白棋落下无气，也不能提子，因此这里是白方的禁入点。",
          "positionRef": "p-6069167f-99d5-49c6-8c2a-b10d220c9ee7",
          "sgfFiles": {
            "9": "go-position-a08a4fbf77ff236a47297247e1893eb1e9cbf1fd3b0f0a638a08062025572879.sgf",
            "13": "go-position-d99c3fbbfaa150835a9f8e050d898a1285e38fa6f8de685de2a509b140d5afaf.sgf",
            "19": "go-position-4a0631e4fbcbbcb4bbec0eb5182aa1fbae829f5eb740a88112418b3b3a98c07b.sgf"
          }
        }
      ]
    },
    {
      "label": "提子后可以落",
      "steps": [
        {
          "label": "观察局面",
          "text": "观察黑棋能否在提掉白棋后落子。",
          "positionRef": "p-f08e463a-ad65-42cf-9a9c-a8514688c3ef",
          "sgfFiles": {
            "9": "go-position-f77589111a49a0c58cbf9aecf7a2213045ad574886e277f1c340aa88b3064a49.sgf",
            "13": "go-position-e168be175fa2dd8cb964a650f7f625d2f2ce08e2e662e9610d1cef0c6217e019.sgf",
            "19": "go-position-84c9a4e432f71dbd21dda51e2a0f6a479d3a6c0867a333781afa8e899929844c.sgf"
          }
        },
        {
          "label": "参考答案",
          "text": "演示落子后的局面。",
          "positionRef": "p-2aed7fad-be22-4949-a458-93a4482884a8",
          "sgfFiles": {
            "9": "go-position-95a726b6e8e64ac6b798752e3cc2898eab1cc1bff14dedf0ce6422fe8c626193.sgf",
            "13": "go-position-7168ddc1032d094782d74f41d438b679f361d5aa5d26806458903075c825c753.sgf",
            "19": "go-position-2ad9dc347117ff1370e2ecda84764b3cd427f0b0cd8fe0cd22d6745a33991fe5.sgf"
          }
        }
      ]
    },
    {
      "label": "连成棋串与行棋方",
      "steps": [
        {
          "label": "观察局面",
          "text": "观察黑棋能否连入已有棋串。",
          "positionRef": "p-520c0b9e-427c-406d-9c62-082c7aa99a88",
          "sgfFiles": {
            "9": "go-position-af757b6310707f020358f505a4ce703ed5fff879c45c8752613d48582dc283cc.sgf",
            "13": "go-position-5b0dcdf0b56b92f7a45b87cde83a653dbda67125ceb4b0491cc53efc2918483d.sgf",
            "19": "go-position-5db2863a9a35b4e5b275a8546a592d4ea7aa5112d27c2a83b7dd3797d900db26.sgf"
          }
        },
        {
          "label": "参考答案",
          "text": "演示落子后的局面。",
          "positionRef": "p-1753405e-b924-4442-b08e-77c06e8b77c0",
          "sgfFiles": {
            "9": "go-position-680fe49cefd40ed8f7a6b119a0341ba947876fd1f5a4cd1e5a917307cbfdd11a.sgf",
            "13": "go-position-f4873a98fc6e0534e48f70dcfc5a9a18984e04b2459a6704f590e9bf716ef3dd.sgf",
            "19": "go-position-242aba4ad110d78e0c5fae49acca87ddd7e5eea562d514a4255a1e4d423c650b.sgf"
          }
        },
        {
          "label": "观察局面",
          "text": "换白方行棋，观察同一个交叉点。",
          "positionRef": "p-8ff6c592-307b-4979-baca-5255785068ea",
          "sgfFiles": {
            "9": "go-position-9cb81a7e801dd25a5348295819da7d90fcd860dcbe86741572173c62b04a1462.sgf",
            "13": "go-position-58a976d57b2a594f6bc1294ac18994f4ff510ef3148db27dd228002d3c24c0a0.sgf",
            "19": "go-position-bf8b9a266ba7fb69847aad0d5b61c996d9a035a03d13bbfc886daf5e5dffb34d.sgf"
          }
        },
        {
          "label": "参考答案",
          "text": "演示落子后的局面。",
          "positionRef": "p-1bd08224-ccca-46f4-882a-537fa1f10351",
          "sgfFiles": {
            "9": "go-position-473a1e7bbce1b9c74a63ff7af3e39227a2a474197eeaf68abf858f81194595fa.sgf",
            "13": "go-position-3646b3373533416d4dfd995786e6752865b3799440e5c898e2a3d0472ec34617.sgf",
            "19": "go-position-7e901e0ce1750ae90926be664e603a4c0f1fecef2fda6dc47282e4f6d943e33b.sgf"
          }
        }
      ]
    },
    {
      "label": "禁入点-02",
      "editorGroup": "demos:1",
      "editorGroupLabel": "禁入点",
      "editorNumber": 2,
      "steps": [
        {
          "label": "题目局面",
          "turn": "W",
          "positionRef": "p-931c30ed-1cb5-4f90-9800-12338deb8c99",
          "sgfFiles": {
            "9": "go-position-9d42bc3abfeb1e1e2d9112716cb85362ac16e9260a3a391b5da4ff8e2d5c952a.sgf",
            "13": "go-position-086b01993437ec891e268ceb9a3500eea091f22b81401e41ae502dfc85b98804.sgf",
            "19": "go-position-0515c35dfd514ff4b3af9c29c518de04cc04b0d9cb0afb67231fbeba25221bee.sgf"
          }
        }
      ]
    },
    {
      "label": "提子后可以落-02",
      "editorGroup": "demos:2",
      "editorGroupLabel": "提子后可以落",
      "editorNumber": 2,
      "steps": [
        {
          "label": "题目局面",
          "positionRef": "p-b9d5a3dc-9ffe-492d-a44d-11ce3144b798",
          "sgfFiles": {
            "9": "go-position-55198a4483b62ee4a9edbfed173543c9a4556101273eb38dd0de6600d4f2ac6c.sgf",
            "13": "go-position-198adb01ea7ddddc970ec1fb07c09b11bd7bbfd2c282b80492a6e5f2b9ee570d.sgf",
            "19": "go-position-30b54874bcd5c69b1842de41f05c77dd94e446e5b4a2615937e897cd0a65220a.sgf"
          }
        }
      ]
    }
  ],
  "practices": [
    {
      "label": "中央禁入点",
      "hint": "观察黑棋落下后有没有气，能不能提走白棋。",
      "steps": [
        {
          "label": "题目局面",
          "text": "操作练习题目局面。",
          "positionRef": "p-fddc51af-1f09-4df2-abb4-04d3a852b635",
          "sgfFiles": {
            "9": "go-position-18f1034157f9b32487bca836281f471f70eec6357fda395364952eaf8f18efca.sgf",
            "13": "go-position-212016935be7cb5030e78f0674c46ab272cee49a8ad082db47e93bcdfab6cbcc.sgf",
            "19": "go-position-8e778061f67bea5d182f17a423a89c825bdaff4ccc7393e8bd2c3839ea2dce2c.sgf"
          }
        },
        {
          "label": "参考答案",
          "text": "演示落子后的局面。",
          "positionRef": "p-d5334384-7c83-40e3-9acb-4e11f7ab835e",
          "sgfFiles": {
            "9": "go-position-109f589eae44d0660ffd46c0864da76c82ab07fbd1b698179406e0adeef96529.sgf",
            "13": "go-position-048cb14317b4bc4a96ffb8d819cc7a9dad97d9dac4672e64149a08b5310ac612.sgf",
            "19": "go-position-1940abd2da43c871fe7f3ec1db0645ca88c773dee850f15af21d2c80794cb677.sgf"
          }
        }
      ]
    },
    {
      "label": "边上禁入点",
      "hint": "棋盘外没有气；检查落子后有没有气，能不能提子。",
      "steps": [
        {
          "label": "题目局面",
          "text": "操作练习题目局面。",
          "anchor": "top",
          "positionRef": "p-ea0b96c2-28c3-4f9d-96fd-32ba3eff5061",
          "sgfFiles": {
            "9": "go-position-62a783d9727a65eb469a5063e133fa6567f8f10b603cf82a2fca496e8d14a3b7.sgf",
            "13": "go-position-b945177332c30799bf5d63e912cd11450edde02c0d323d286b0e9d0e08e54edc.sgf",
            "19": "go-position-3120527b65427edf2126a212719124d80215af090f2ae35ba126f0e2f3790ba6.sgf"
          }
        },
        {
          "label": "参考答案",
          "text": "演示落子后的局面。",
          "anchor": "top",
          "positionRef": "p-41612f99-756a-4a6c-a305-5f47419755cb",
          "sgfFiles": {
            "9": "go-position-3c9c3b98cd78c7024a00ae2dcbad1b67a275a78ef8a2ff8ea9278cb12fce5bfc.sgf",
            "13": "go-position-6adc476169f725d45900372c60b2815a0a0b480e9af1b970eadacc89ffe1203e.sgf",
            "19": "go-position-90f7b6de016eb9afcfb6d77b4d7a40ab8ec03ee401593c8245da750025ae7291.sgf"
          }
        }
      ]
    },
    {
      "label": "角上禁入点",
      "hint": "角上只有两个相邻交叉点，检查黑棋落下后有没有气。",
      "steps": [
        {
          "label": "题目局面",
          "text": "操作练习题目局面。",
          "corner": true,
          "positionRef": "p-8ca4f68f-c627-47a6-8c36-e38fadfbff3b",
          "sgfFiles": {
            "9": "go-position-a2f9d12f93a5f24b4bc3cf00d88e3dd8e727ccb95cd773faccf51d9bedf7b8d6.sgf",
            "13": "go-position-f96e1a84fafbdad16a3c09a3c3e5b542591eb81a1f9594d591338c673b10855b.sgf",
            "19": "go-position-981f47f6abad968be4f8d0e10c98bcee34a310bdeb2becaa33004e0e7f567a82.sgf"
          }
        },
        {
          "label": "参考答案",
          "text": "演示落子后的局面。",
          "corner": true,
          "positionRef": "p-e2286728-0099-4b68-89d8-7041d9a1744a",
          "sgfFiles": {
            "9": "go-position-60b712c758951d491bef4ecc7090941d9d1d5fbd0c87532b71e2dbe742e22962.sgf",
            "13": "go-position-209a916d35e4bb6b2f8d6dd0fb0464f597889b3846ffe95ed50ca3d41efbfc8c.sgf",
            "19": "go-position-b412aa8189cefcc5336b706fd606263f358c96eaed0f14a241c05787926a8e03.sgf"
          }
        }
      ]
    },
    {
      "label": "提子后可以落",
      "hint": "黑棋能否先提掉白棋，再在腾出的点落子？",
      "steps": [
        {
          "label": "题目局面",
          "text": "操作练习题目局面。",
          "positionRef": "p-6230b92d-9530-4a60-94d1-66ce0349d020",
          "sgfFiles": {
            "9": "go-position-4579f00cd6da2dd315623e2de5c3b58de5513d6b81ec35d871d09ef088db7863.sgf",
            "13": "go-position-23d529f355d68d082db74b83905cd2d99c4a1f4fc26536977acb71f662ca68dc.sgf",
            "19": "go-position-2bb275b321d3abc4795ea24547931324d3dc6e6515189c582c00abf749c6a7e3.sgf"
          }
        },
        {
          "label": "参考答案",
          "text": "演示落子后的局面。",
          "positionRef": "p-9e217a31-456e-440c-86e8-41445f3a32b1",
          "sgfFiles": {
            "9": "go-position-baf2312fad4a6cadecaa35bc0dc5d4638f466ec6c493d9d840ca362d253b3d79.sgf",
            "13": "go-position-afb704bdbfc2b2a82842076c1db4abade5e3d51a1151abc38a8433172a31ec26.sgf",
            "19": "go-position-4e8f17dc6e6baaa504275b210b7d3ea3d9a1d966b94e46433939b1a5f7f83dfc.sgf"
          }
        }
      ]
    },
    {
      "label": "连入有气的棋串",
      "hint": "看整个棋串落子后是否仍有气。",
      "steps": [
        {
          "label": "题目局面",
          "text": "操作练习题目局面。",
          "positionRef": "p-28d343e9-f239-49a2-ae8d-873f91cb8883",
          "sgfFiles": {
            "9": "go-position-cfa1745b32a376a38b20fca2aeeaf41d3dd4dd13ed80b6b3dc6e84456444ecd4.sgf",
            "13": "go-position-6be5209e2da63e93b8d5422661efa2147387c1e42f951c48891150726f2f2eff.sgf",
            "19": "go-position-3071bbddeb734e940e29603c464b9bcfd7d992ef287605cf8f634cab300b29de.sgf"
          }
        },
        {
          "label": "参考答案",
          "text": "演示落子后的局面。",
          "positionRef": "p-e49a4d98-3a84-4fb3-b704-ed0f012002e0",
          "sgfFiles": {
            "9": "go-position-3b3ca3c64cecf15fac2dc2b3c6c42cde413d2fd1c8f8a5d96e4af311b3ddb790.sgf",
            "13": "go-position-3b0b1d5445365cfd904e554bd77aedcf62d9c49c948d34dd45545ad8f8691466.sgf",
            "19": "go-position-1feeab97daf9f7c573253f303c18cd431824cb552558847a8785b6edcb80f367.sgf"
          }
        }
      ]
    },
    {
      "label": "盘中虎口",
      "hint": "找一找三个方向有黑棋、还有一个方向空着的交叉点。",
      "steps": [
        {
          "label": "题目局面",
          "positionRef": "p-e3b25c39-5b2f-44bc-bec1-ccab117e16c8",
          "sgfFiles": {
            "9": "go-position-2f0d7ec41a911bcdf26cc7230eae680a51f9c53e92d3f29c05643da9a12837a9.sgf",
            "13": "go-position-43b15a949020370625f9a53a2aa2ac2d461029f6c72e34181812cfa5104364f8.sgf",
            "19": "go-position-bac02951a82c347cc9c59e0d5eeaaf63ab980bb5ed39101d42e015e6dbac1e85.sgf"
          }
        },
        {
          "label": "参考答案",
          "positionRef": "p-6222dfc0-ccff-4a05-b6ea-d7d1cb5a7894",
          "sgfFiles": {
            "9": "go-position-620a118e85322c0191471ad2f5ec532fd6c72033928a5626705ae8c6f5e1cfe7.sgf",
            "13": "go-position-19ce90acf43adc995b793f53de6f5e180f078ce082e5221aeb29b60e03cd237a.sgf",
            "19": "go-position-8ba4eb10e51699941a77f37bf88f5a3dc8cc09a50325d5a1bbe205763e453f5f.sgf"
          }
        }
      ]
    },
    {
      "label": "边上虎口",
      "hint": "棋盘外没有交叉点，找一找边上两颗黑棋之间的空点。",
      "steps": [
        {
          "label": "题目局面",
          "anchor": "top",
          "positionRef": "p-5deaed66-9ce1-4bea-a027-c0bb06651266",
          "sgfFiles": {
            "9": "go-position-861540b6104302134004c3bf68d99406b9bd4bd92567d33ab7ef385a0ab6b744.sgf",
            "13": "go-position-2a8056563a55b02355c3f9a6ef21a507bb2ee33c7a7b47c4eb191653b4de2030.sgf",
            "19": "go-position-62b4db476a0da09d19319bbb79338b3e56a26b95e56f487913adf49d5322906b.sgf"
          }
        },
        {
          "label": "参考答案",
          "anchor": "top",
          "positionRef": "p-9e1c186f-a71c-4f63-9fdf-0c7a03359498",
          "sgfFiles": {
            "9": "go-position-df8732fa6e900593d85e0ae46ea5700ec80ca0fc56eba43f8801bf15916bba65.sgf",
            "13": "go-position-bfd6950ff5d28d81e00c92ab6adec3f897635396ca2b6f502a0875d935cb73c2.sgf",
            "19": "go-position-3782bbc3f1b33660c88bf8e26ffab5f056d085f6e252bcea4de4d5507ce5ab6e.sgf"
          }
        }
      ]
    },
    {
      "label": "角上虎口",
      "hint": "棋盘外没有交叉点，找一找角上紧挨黑棋的空点。",
      "steps": [
        {
          "label": "题目局面",
          "corner": true,
          "positionRef": "p-7e77e04a-88e4-4fd1-90cb-31604098d98b",
          "sgfFiles": {
            "9": "go-position-623040ff280c7adfb440da8793dcc8b7aae38d0d08e4ab4d39291adadd5ac5c8.sgf",
            "13": "go-position-6fa2829bb06f411ffc8e196807a1dd9200d57722e9a7a81f59aa627ee8d1280a.sgf",
            "19": "go-position-75be9bac4cb72ce388b6d6b969d1dbf22e11b128716399f87d684afabb9c5e72.sgf"
          }
        },
        {
          "label": "参考答案",
          "corner": true,
          "positionRef": "p-f7a4ca89-612c-4879-a961-3210a4782784",
          "sgfFiles": {
            "9": "go-position-0036c93aeb30a10e170abdafd26cb6cc834521f6a462f37f8bc5b9cdbad432ee.sgf",
            "13": "go-position-4d48e7f40d49ffadc2c18aeadf1094d60c8f210276dc6b54fb939b05cb3dda62.sgf",
            "19": "go-position-e40824611bd04d652c7b1ba03f2e7b49dc66e5985842ff9f5a2a0dea4be1f88b.sgf"
          }
        }
      ]
    },
    {
      "label": "虎口-04",
      "steps": [
        {
          "label": "题目局面",
          "corner": true,
          "positionRef": "p-c6a5cf21-03bc-4467-a4f7-28110602360d",
          "sgfFiles": {
            "9": "go-position-8539739cc31550ee9b209a59687dd2d4c84caec36e8b37cc66c8bcf7b58e6255.sgf",
            "13": "go-position-800543e0e0610332c5a442bd29a0ff89486b6c0858eff74a093214ed9f24c2d3.sgf",
            "19": "go-position-96aac551cff0204d85b36377c95fd9b87be01d9f5eb6225bdd74f039488e6a63.sgf"
          }
        },
        {
          "label": "参考答案",
          "corner": true,
          "positionRef": "p-0a787612-bd78-45f1-9132-000626579eae",
          "sgfFiles": {
            "9": "go-position-bc2657313560750a7cd7571857b253fa4050c704ac641f878c0f52f49cb317b9.sgf",
            "13": "go-position-f8fe054652f7e2df792c02c0b8996a7972a7f8c0799d8d7c86bd22c0dcd6b82c.sgf",
            "19": "go-position-8f772bd9cbb9231350288fa24fd2414b52b1184ea34723c9b6f63574606a9adc.sgf"
          }
        }
      ],
      "hint": "仔细观察左上角和边上，找一找黑棋围出的虎口空点。"
    },
    {
      "label": "禁入点-04",
      "editorGroup": "practices:1",
      "editorGroupLabel": "禁入点",
      "editorNumber": 4,
      "steps": [
        {
          "label": "题目局面",
          "corner": true,
          "positionRef": "p-83284b3c-de21-496e-adfa-c2013a2796f2",
          "sgfFiles": {
            "9": "go-position-3b41daa3a2b71afcd04fa0bb734638a8b731c1b59938346e6c100a2b5b6f784a.sgf",
            "13": "go-position-2b463e919d64e91a1ce151c8479724f629ef4155eac2efb1e9dc567d1a242f5d.sgf",
            "19": "go-position-2a1056c69a22c970be532453c6dfdb05d84ec2fbdf9b2a9e2d0c3a3655a67681.sgf"
          }
        }
      ]
    },
    {
      "label": "可吃即可落-02",
      "editorGroup": "practices:2",
      "editorGroupLabel": "可吃即可落",
      "editorNumber": 2,
      "steps": [
        {
          "label": "题目局面",
          "sgfFiles": {
            "9": "go-position-71f8bace6048d7729f5063e141db6ce25ce3ddd2c57ba28b0a5e878000ea0a02.sgf",
            "13": "go-position-3971d3d821acf418ac3a351281e9fced2f8b6c0a5dc694f12557b5b118dfb91d.sgf",
            "19": "go-position-3241e604210285ba09ee346e5ef0e8c66bae35e44e785a89ce8e8de790904af1.sgf"
          },
          "positionRef": "p-539d4592-b977-4129-ae87-cee8529c3d74"
        }
      ]
    }
  ],
  "quizzes": [
    {
      "label": "判断禁入点",
      "question": "轮到黑方，这个点能落子吗？",
      "answers": [
        "不能，黑棋无气且不能提子",
        "可以，交叉点是空的就能落"
      ],
      "correct": 0,
      "steps": [
        {
          "label": "题目局面",
          "positionRef": "p-d33f5f2f-0277-4b7e-b83b-cafe3a4c3ac8",
          "sgfFiles": {
            "9": "go-position-697d4a2c65970e8c68ce001d7870e7d65155e88d197c5e51df9639d14489104d.sgf",
            "13": "go-position-b9914f8617d6fd383b56c605f5f59feb492a71eafbab58b71a62f8dad95a9402.sgf",
            "19": "go-position-14e07602c4172925ef6f8cb676e815606729e20caa00ec9c50cc0af2601bff5c.sgf"
          }
        },
        {
          "label": "参考答案",
          "positionRef": "p-4836f363-03bf-4f5f-8cd6-cb4b0f19660d",
          "sgfFiles": {
            "9": "go-position-217cb18e2723399d4d8fa043969269a72485295bc26fc46b844b0d7e0f9a7f9c.sgf",
            "13": "go-position-f4ced8ae1d3ac92c1ba72f73f8923b68e36603a7a91e0cbbcc2da7620e61bb5c.sgf",
            "19": "go-position-9a425f1ed0cb5da394927c5ce702ca6c74c181549db23495d9d29d18866bec00.sgf"
          }
        }
      ]
    },
    {
      "label": "提子例外",
      "question": "轮到黑方，这个点能落子吗？",
      "answers": [
        "不能，四周没有空点",
        "可以，落子同时提走白棋"
      ],
      "correct": 1,
      "steps": [
        {
          "label": "题目局面",
          "positionRef": "p-f10482b5-d729-48fe-81b9-9b8f6c90ea8c",
          "sgfFiles": {
            "9": "go-position-e01dc76f830e8c75d21469b876163d414299a99920746ecffd89e56f8fee5aa3.sgf",
            "13": "go-position-7a44fff408ec909141b669b365e40597525403eb98ddc67340817ede96fecc8a.sgf",
            "19": "go-position-fd98688c107c6d733b5a69083f64eb9bf2de3de87676b0587c6043c7a8e7ca55.sgf"
          }
        },
        {
          "label": "参考答案",
          "positionRef": "p-41234707-ecc4-4bf7-8bb0-9441bfc4ada1",
          "sgfFiles": {
            "9": "go-position-0ef21dd01ae7e50034d30b511b2c4df362e93883bf33e427575a536d1cb486e9.sgf",
            "13": "go-position-410fd33ae9ce74e26c7e86fdc7d4d30b4759743035f6b49e46df46345f13bdb4.sgf",
            "19": "go-position-4bc518a35b3cfa6aba91508e5af5c666cbeb6f77c6fde839be3b09e9f4201a3b.sgf"
          }
        }
      ]
    },
    {
      "label": "角上的禁入点",
      "question": "轮到黑方，这个角上的点能落子吗？",
      "answers": [
        "可以，棋盘外还有气",
        "不能，落子后无气且不能提子"
      ],
      "correct": 1,
      "steps": [
        {
          "label": "题目局面",
          "corner": true,
          "positionRef": "p-96a80afa-f897-4b28-8d0b-96cd9a8a7f1f",
          "sgfFiles": {
            "9": "go-position-013faea928913393894fae6a99fc2ecf08c22b8de7309bf321ed41095f3a4648.sgf",
            "13": "go-position-571b59ac7bbab412c5df6d9c24b73ceeb91cd0d444fd3a34dbcd9093bd339c6d.sgf",
            "19": "go-position-ba61eb37c7faba5ea8dae530103f6550d391f5a4a1bbcf2c430896906aaf44dc.sgf"
          }
        },
        {
          "label": "参考答案",
          "corner": true,
          "positionRef": "p-337e44f2-dfd8-40b7-bc56-8585188b87e1",
          "sgfFiles": {
            "9": "go-position-8fca66dbb9fe1ad0fa86f54f9bf85091c9f72a03422989894c3932557937ab95.sgf",
            "13": "go-position-feaa713f0b21410810461a965f444ea4c2311c2015461313ee8e81c8326f80b2.sgf",
            "19": "go-position-6b52afd8ec4432554f96b1afd5062c755c276ad11fba46a3c7f0b72e5b547181.sgf"
          }
        }
      ]
    },
    {
      "label": "连入己方棋串",
      "question": "轮到黑方，这个点四周都没有空点，还能落子吗？",
      "answers": [
        "可以，连入的黑棋串仍有气",
        "不能，四周没有空点就一定禁入"
      ],
      "correct": 0,
      "steps": [
        {
          "label": "题目局面",
          "positionRef": "p-55b15ced-a241-4091-8c11-21c55d9912cd",
          "sgfFiles": {
            "9": "go-position-70be7f2570696b6256e987877c947e2446af5f84bbf8f6741b22197e214e3b6d.sgf",
            "13": "go-position-6b4b9c15c35a85ed5fb70c460c381045f57196c1a6f8d9a5d57ec3353bc2346e.sgf",
            "19": "go-position-1d90d4c3e27f122cf645fdf6df215a86d32f2927848c2cd5974805b2bcf603fd.sgf"
          }
        },
        {
          "label": "参考答案",
          "positionRef": "p-bc110cf2-597e-4a12-9f6e-a0ad269300b5",
          "sgfFiles": {
            "9": "go-position-b1161e6b938112a4d18ece76b4d45db646c85a53343491881e753ab9570298d2.sgf",
            "13": "go-position-98e2eeac2e8a9c6de1fb6901d0bcfad3cf1a4dd8c462fdb5ba3445c26c848e8f.sgf",
            "19": "go-position-95215696390b41c8f8bcb7b57ca552b6e81fd873f3d135dfdf4736b28c89f1fa.sgf"
          }
        }
      ]
    },
    {
      "label": "换白方行棋",
      "question": "换成白方行棋，白棋能落在圈出的点吗？",
      "answers": [
        "不能，这个点永远禁止落子",
        "可以，白棋连成的棋串仍有气"
      ],
      "correct": 1,
      "turn": "W",
      "steps": [
        {
          "label": "题目局面",
          "positionRef": "p-6a5365a1-b8f7-4f5d-9555-75c2b417b50f",
          "sgfFiles": {
            "9": "go-position-ed979db5b37014adc8b41f7dbe72d59097dac12098f5f2278ffeaa263aeac502.sgf",
            "13": "go-position-b5b66700c88b8ce536832ec9a3bdc6ddc4f0317921b3c6a521984d4f97da093a.sgf",
            "19": "go-position-7e73d276f3afa14f765d73eaa5b02c51a6a1cbab7922c4ef84988824ca8f848f.sgf"
          }
        },
        {
          "label": "参考答案",
          "positionRef": "p-3de95325-0437-4625-a902-bf00df8e1a0f",
          "sgfFiles": {
            "9": "go-position-404ae5db874721a6cc1bfa0a79ad65eac977e56b1fdbb31e91a362b9e6468a63.sgf",
            "13": "go-position-115ea000eeeb090df3c26a738f94d11f096fcbf857bef839763675279034ea4a.sgf",
            "19": "go-position-0ac8b3870221cbcc15a60992567878424466b42632d0b275aa35eccfbf5c9856.sgf"
          }
        }
      ]
    }
  ],
  "format": "sgf-positions-v2"
};
