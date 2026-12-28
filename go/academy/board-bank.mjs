export default {
  "demos": [
    {
      "label": "认识棋盘",
      "steps": [
        {
          "highlights": {
            "horizontal": "middle",
            "animation": "sweep-horizontal"
          },
          "text": "先看横线：棋盘上从左向右延伸的线叫横线。",
          "sgfFiles": {
            "9": "go-position-dc85b6ae4b2dbde3455de964525ea701647de15b2293d6e60785eb37b9fd003d.sgf",
            "13": "go-position-4691ce1b77c5f49a05a4213f04e67dab1aee17ceade959bd6190e7eaf2c2d366.sgf",
            "19": "go-position-9a6a0529d4dfc732923b2a00de57f7e1085ba128262407aa9e723ee3d43e531d.sgf"
          },
          "positionRef": "p-bedc7b87-3adc-4f41-a742-50163f42013f"
        },
        {
          "highlights": {
            "vertical": "middle",
            "animation": ["sweep-vertical", "blink-grid"]
          },
          "text": "从上向下延伸的线叫竖线。横线和竖线组成棋盘的网格。",
          "sgfFiles": {
            "9": "go-position-d4c0b5c32555995894e89d470f8c54edc6277de4d7b37cbe8ebb3a40559f9346.sgf",
            "13": "go-position-f6f93d2d9d9d47e3a1028bc05139d9ce372f0cca3a9be575697bbfe7f3c957aa.sgf",
            "19": "go-position-ef9e8b5528f1157c354aca58d6620c72e8397cfbd015750b51ef965607b48e97.sgf"
          },
          "positionRef": "p-562f35c7-92e4-43a0-a446-64559a2c2594"
        },
        {
          "highlights": {
            "border": true,
            "animation": "blink-border"
          },
          "text": "棋盘最外侧的线围成边框。",
          "sgfFiles": {
            "9": "go-position-c26516f67aa7b7e7cb0e68c7b6d2070f0f474822702f20acd2fe614ec396579b.sgf",
            "13": "go-position-05ec52ec69064c950819e395445469fbde42d76a7b9b27ed74d915c49618eda2.sgf",
            "19": "go-position-111e44d8aa12cae6b4657ec3f7d18701d8181e916d84c4a36df5b59e8fedc020.sgf"
          },
          "positionRef": "p-74ccf52c-0e77-487f-8ada-0c2160b8afaf"
        },
        {
          "highlights": {
            "intersections": "all",
            "animation": "blink-intersections"
          },
          "text": "横线和竖线相交的位置叫交叉点，围棋棋子就落在交叉点上。",
          "sgfFiles": {
            "9": "go-position-f06851fc950d999c250c78da1c061ebe1303eb53909d2c409b5dd6354a5c3e7c.sgf",
            "13": "go-position-4ec29184cc0697c43c33bdb35d3e139d81b24ea6485350f2b69e09e828889b2f.sgf",
            "19": "go-position-d6875062d9b76bc940f8caf239470d7c4639042ae94e4a984a9c68577b154c6a.sgf"
          },
          "positionRef": "p-3f0d1dce-b814-47c4-8bff-6e0e1ca400c7"
        },
        {
          "highlights": {
            "border": true,
            "intersections": "border",
            "animation": "blink-intersections"
          },
          "text": "边框上的交叉点也可以落子。",
          "sgfFiles": {
            "9": "go-position-73d19073de5cd85f348a9ea68dcf7419647ce6a433d73438c160e83defe3b978.sgf",
            "13": "go-position-c2e5cbba527f2e8ccbd1aeda546c57704b28db13caa0a9599baa5ff856d5af85.sgf",
            "19": "go-position-85d4fd5c5f7d51e4045bba817b8529c329e3aa6f15f1da6adc036c152fff086e.sgf"
          },
          "positionRef": "p-01adf335-8537-4850-ac8d-be631fee2b3e"
        }
      ]
    },
    {
      "label": "认识坐标",
      "steps": [
        {
          "selected": "center",
          "highlights": {
            "coordinates": [
              "center"
            ],
            "intersections": [
              "center"
            ],
            "animation": "blink-coordinates"
          },
          "text": "每个交叉点都能用坐标表示：先读横向字母，再读纵向数字。中央的黑棋在 {center}。",
          "sgfFiles": {
            "9": "go-position-0229d383f2df49320f602de2414c9cfa7eac8284e4c14d3e104da1fda50378ad.sgf",
            "13": "go-position-5b1161107fa917a089310b1bf2d8fd872628baedc8bcc357956c700d56bba1f0.sgf",
            "19": "go-position-71328c85c24bd504a2342eb970c2e049640717bdd3a9c48425ef68f8582e97f2.sgf"
          },
          "positionRef": "p-aebfb228-5e03-44e5-9b69-fa1d5242f271"
        },
        {
          "selected": "corner",
          "highlights": {
            "coordinates": [
              "corner",
              "bottomRight"
            ],
            "intersections": [
              "corner",
              "bottomRight"
            ],
            "animation": "blink-coordinates"
          },
          "text": "字母从左向右，数字从下向上增加。左上角白棋在 {corner}，右下角黑棋在 {bottomRight}。字母跳过 I，避免与数字 1 混淆。",
          "sgfFiles": {
            "9": "go-position-717ccb0ead8db1e545e56884e92926abbe76f5617f61c81fd3ac8eba9375d584.sgf",
            "13": "go-position-5a234be4f81c44fc55c309d4e9df60ed52295f7c815630c82159199ec07fa9dc.sgf",
            "19": "go-position-ce018c88d7965227505d14824c44474b8d39e3d35c96e64701660a54e68be217.sgf"
          },
          "positionRef": "p-bf16d05e-8315-4ee0-93b8-667787ffbac7"
        },
        {
          "selected": "top",
          "turn": "B",
          "highlights": {
            "coordinates": ["top"],
            "intersections": ["top"],
            "animation": "blink-coordinates"
          },
          "text": "边上的交叉点也可以落子，白棋在 {top}。",
          "sgfFiles": {
            "9": "go-position-a7c5b5b5d3a6b0ff563269352953c53952069657c69a31f0ed5893deb500f4c8.sgf",
            "13": "go-position-b68f2f2e16dd99a4d4ca8aadcdc683da33081e38be9a22a965d0b3140a706769.sgf",
            "19": "go-position-1d47ce156af3ac1105655b0f7eaf7688f632b6171dd0d9e5e71ae0c959b0e281.sgf"
          },
          "positionRef": "p-6faa1eee-9061-4974-9245-8e1fdadaac85"
        },
        {
          "highlights": {
            "intersections": "stars",
            "animation": "blink-intersections"
          },
          "text": "星是棋盘上的标记点，可以帮助我们识别位置、划分区域。",
          "sgfFiles": {
            "9": "go-position-2dca45d4bb1217fe31cf3da505e5e7453f696cfa2cadc643f8c6879613503ab3.sgf",
            "13": "go-position-1bf66b159631f7577ffac183d4e99b0cf2a23d5412eb0003b7ff719a4929359a.sgf",
            "19": "go-position-f0b832b8e97fbb1edb3a633535254e6cda995d97091f4fafc59d081256a7b367.sgf"
          },
          "positionRef": "p-bd1e3bf5-c6ac-42e4-9bb2-ba21508453d2"
        }
      ]
    },
    {
      "label": "棋盘种类",
      "steps": [
        {
          "boardSize": 9,
          "text": "这是九路棋盘，棋盘比较小，适合初学者练习。",
          "sgfFiles": {
            "9": "go-position-0279eed4d66b24cf95ac15b43dacb4dac8be27591a574dad498ea62daeb56fde.sgf",
            "13": "go-position-1f85669dcccfeec1578fed98475daec4cc5ac0e2b07a2c95a128d61a4234bf16.sgf",
            "19": "go-position-c5fadaf25bcce6a81e34e0df381589d28a0defa85dbe89e668183472d309b611.sgf"
          },
          "positionRef": "p-afe4edee-c25d-4313-b561-f6445129f65a"
        },
        {
          "boardSize": 13,
          "text": "这是十三路棋盘，可以作为由九路到十九路的过渡练习。",
          "sgfFiles": {
            "9": "go-position-510be59ed8e9ca2fbbf410b4727083b3e6b309015d0f67293b0a7a4851d1cf67.sgf",
            "13": "go-position-1c9a4aa480368e8927dae16c9acf5f4eb8d50cfa775c03aa0aec50aba9530ef9.sgf",
            "19": "go-position-7d685e364e2ffe5f9a3946b08eea67fa4d26d21fcf72981499911bf2f6d1bdf5.sgf"
          },
          "positionRef": "p-13d79b5a-65bc-4d86-b0ba-66d246df13fa"
        },
        {
          "boardSize": 19,
          "text": "这是十九路棋盘，是正式比赛使用的标准棋盘，中间的星也叫天元。你可以用棋盘下方的选项切换大小。",
          "sgfFiles": {
            "9": "go-position-c9aa2b291456d1e645ea20822d2aec019ae0d867871564fdbf8524e2c3cd7e72.sgf",
            "13": "go-position-e8c890f4e9d4820115997e0d7224382d5d62f55c0ef572bf5b573c83673f7a24.sgf",
            "19": "go-position-1e468f7685637544a66ea3c7f0a1601466a1305e73b0806e85b1fb6c5d574a52.sgf"
          },
          "positionRef": "p-73eb99fc-6063-469e-9752-e5322da7d7a1"
        }
      ]
    },
    {
      "label": "走棋规则",
      "steps": [
        {
          "text": "一盘棋开始时由黑方先下。",
          "sgfFiles": {
            "9": "go-position-b76ed7ccb93800b2aea3158bc1e3cf9253541ddd69186c22c07250e53dadae05.sgf",
            "13": "go-position-b4e2b2faa912ec1f8da716d2ba761579a8eb4f2de130b643af5ebff5d338935e.sgf",
            "19": "go-position-d8315df7688985df5683edd01053cd9e620dee46c7ae6a5f5e97ae8a70ae5ecd.sgf"
          },
          "positionRef": "p-74c77c1b-6491-43b0-8a71-cbc4b07a0552"
        },
        {
          "selected": "bottomRightStar",
          "turn": "W",
          "text": "黑方先在右下角的星落下一子，接下来轮到白方。",
          "sgfFiles": {
            "9": "go-position-42778ae05159fd9217cd84ca9029f1351917706bdcf2fcce20de40283b7d18d0.sgf",
            "13": "go-position-84b55f2afc0860aae1935beacc7acf178c8e0f6809e13e40f28e74e3ca0fb11b.sgf",
            "19": "go-position-30882229f8a65fdceef9ee59582891983a20565af96dd4b8c442600cc58c8e44.sgf"
          },
          "positionRef": "p-ae76f2c3-2312-47c5-8f7b-9a17f0d494e2"
        },
        {
          "selected": "topLeftStar",
          "turn": "B",
          "text": "白方在左上角的星落下一子，黑棋仍留在右下角的星。接下来轮到黑方。",
          "sgfFiles": {
            "9": "go-position-91c96d6ad1fef0ac4822eb03841467080b6dede53c29a89b3caca4fba7ec257c.sgf",
            "13": "go-position-f2417a5f27a97d6aeb4a222cb479c0257b59e1345ba83375b77efd5e3516a7d6.sgf",
            "19": "go-position-135ef952cb032f973c3af5816d672dd8d8e5fd7e871739ed818d7c33c3bf7ad4.sgf"
          },
          "positionRef": "p-c55543b5-c6fa-4ed6-a646-4223ac11f787"
        },
        {
          "selected": "topRightStar",
          "turn": "W",
          "text": "黑方在右上角的星落子。黑先白后，一人一手，落下的棋子不会移动。",
          "sgfFiles": {
            "9": "go-position-872a2e097c355395240d7c9535da97288e5c7ba9b7963380ed24efa943d16ad5.sgf",
            "13": "go-position-b630197fda6d1d19b91a98b28ac5ffd03dd30343f493a3583a339f2429402e23.sgf",
            "19": "go-position-ac44f0931482d4764018451b54c201098d30b114fe02d60e49115e0605220986.sgf"
          },
          "positionRef": "p-e4c8a221-e568-49e5-94ed-3dae1a9bcab2"
        }
      ]
    }
  ],
  "practices": [
    {
      "label": "落子练习",
      "prompt": "按提示在不同位置落子，黑白轮流行棋。",
      "moves": [
        { "region": "corner-stars", "count": 4 },
        { "region": "side-stars", "count": 2 },
        { "region": "end-stars", "count": 2 },
        { "region": "center-star", "count": 1 },
        { "region": "corners", "count": 4 },
        { "region": "side-edges", "count": 2 },
        { "region": "end-edges", "count": 2 },
        { "region": "any-empty", "count": 2 }
      ],
      "sgfFiles": {
        "9": "go-position-fca6a47dd1703ff3fc509677072603263b6f0b43e9d1822b41af1b79a2a2a83e.sgf",
        "13": "go-position-3004223ecec16bca73f3eb6ea72ac522d8dc21fd7ff529b346e93e4ada721931.sgf",
        "19": "go-position-b194e5f50175c0af45a4d610bd7242841888e1a1fca3c2a39ec6b6b8fbc56866.sgf"
      },
      "positionRef": "p-07faafa7-1b34-406a-9070-2b0148e7867a"
    }
  ],
  "revision": 13,
  "format": "sgf-positions-v2"
};
