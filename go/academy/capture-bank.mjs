export default {
  "revision": 11,
  "demos": [
    {
      "label": "最后一口气",
      "steps": [
        {
          "text": "观察白棋的最后一口气。",
          "solutions": {
            "9": {
              "target": [
                4,
                4
              ],
              "move": [
                5,
                4
              ],
              "count": 1
            },
            "13": {
              "target": [
                6,
                6
              ],
              "move": [
                7,
                6
              ],
              "count": 1
            },
            "19": {
              "target": [
                9,
                9
              ],
              "move": [
                10,
                9
              ],
              "count": 1
            }
          },
          "positionRef": "p-9c8f5593-dde6-40fc-afa7-303b5d4c3618",
          "sgfFiles": {
            "9": "go-position-98ee663358d787ff8e3cd67bb260a80cd5f426f10b3a882e292719255581c48e.sgf",
            "13": "go-position-7207a56b90142bb32344e92b33956cbcfd8ae6f608bccca2ec3f2b869c95ccb0.sgf",
            "19": "go-position-15d3fed896474715970e4bdfacf5f3f8bca3b6a32b09a667dcb80ed7b38cd2ae.sgf"
          }
        }
      ]
    },
    {
      "label": "边与角上的提子",
      "steps": [
        {
          "text": "观察棋盘边上的提子。",
          "anchor": "top",
          "solutions": {
            "9": {
              "target": [
                0,
                4
              ],
              "move": [
                0,
                3
              ],
              "count": 1
            },
            "13": {
              "target": [
                0,
                6
              ],
              "move": [
                0,
                5
              ],
              "count": 1
            },
            "19": {
              "target": [
                0,
                9
              ],
              "move": [
                0,
                8
              ],
              "count": 1
            }
          },
          "positionRef": "p-163297b1-a347-48b1-ac47-bcfa9f5d99c9",
          "sgfFiles": {
            "9": "go-position-56a941a3ee6e63637073add61f25dfdd68161b3db494f257e393ecaffb406d42.sgf",
            "13": "go-position-6084a77261fc40b435f18fd458f2200e957a60f3177907ec53f42372b262c7fe.sgf",
            "19": "go-position-d217471ca9464cce17e73f92c9ca32616c63bd988ac63c72f7448176502d4d29.sgf"
          }
        },
        {
          "text": "观察棋盘角上的提子。",
          "anchor": "top-left",
          "solutions": {
            "9": {
              "target": [
                0,
                0
              ],
              "move": [
                1,
                0
              ],
              "count": 1
            },
            "13": {
              "target": [
                0,
                0
              ],
              "move": [
                1,
                0
              ],
              "count": 1
            },
            "19": {
              "target": [
                0,
                0
              ],
              "move": [
                1,
                0
              ],
              "count": 1
            }
          },
          "positionRef": "p-144094e2-2daf-42b5-9f55-3875dd8cda2c",
          "sgfFiles": {
            "9": "go-position-072e7fb07270007f5d584559d6942795bb5f317e4ba8fb790c3091a91be81051.sgf",
            "13": "go-position-685165ba911147d7913a04dd9cea2c6f3e72c96aa68d91aea7c86efa16fd4ee1.sgf",
            "19": "go-position-1123fc3e4617342daa026bb155c5a4b74a37770a7adee1d324a96a853fb351d9.sgf"
          }
        }
      ]
    },
    {
      "label": "整串一起提",
      "steps": [
        {
          "text": "观察整串白棋怎样被提走。",
          "solutions": {
            "9": {
              "target": [
                4,
                4
              ],
              "move": [
                4,
                6
              ],
              "count": 2
            },
            "13": {
              "target": [
                6,
                6
              ],
              "move": [
                6,
                8
              ],
              "count": 2
            },
            "19": {
              "target": [
                9,
                9
              ],
              "move": [
                9,
                11
              ],
              "count": 2
            }
          },
          "positionRef": "p-2667861d-8cf8-45da-8eea-f63339aca0f0",
          "sgfFiles": {
            "9": "go-position-34a21a67643707c73746a8b72352f91c82f27fcf12814c92914fdd8776bf8329.sgf",
            "13": "go-position-20eeb69380dd153281b0b02e38d1671c61e6598d57a006a03d55a7ca7c6197ef.sgf",
            "19": "go-position-da48cdf094be52823cd3f7f948a5f887a7a5132bfed1b6d59873ac2a2e043ce7.sgf"
          }
        }
      ]
    }
  ],
  "practices": [
    {
      "label": "中央提一子",
      "hint": "先找圈出的白棋串，再找它上下左右紧挨着的空点。",
      "examples": [
        {
          "label": "例子一",
          "number": 1,
          "solutions": {
            "9": {
              "target": [
                4,
                4
              ],
              "move": [
                5,
                4
              ],
              "count": 1
            },
            "13": {
              "target": [
                6,
                6
              ],
              "move": [
                7,
                6
              ],
              "count": 1
            },
            "19": {
              "target": [
                9,
                9
              ],
              "move": [
                10,
                9
              ],
              "count": 1
            }
          },
          "positionRef": "p-243823a2-c98f-458a-bce9-0e22d3f46ed9",
          "sgfFiles": {
            "9": "go-position-d187398c6474ff33294f2090d4c1db47d70951db83790568f3144bf9e0f65620.sgf",
            "13": "go-position-b8bac39e6613a3c819e14ae0909efe15aa92ec76aa434b155cf3a15c9288d8e0.sgf",
            "19": "go-position-7ed84772315651f3eafebce9d59d86ca2d1e749954d8514517763309eb389c26.sgf"
          }
        },
        {
          "label": "例子 2",
          "number": 2,
          "anchor": "",
          "pendingTargets": [
            13,
            19
          ],
          "positionRef": "p-0f3e2497-fd5c-4675-9102-0ce9b052475a",
          "solutions": {
            "9": {
              "mode": "play",
              "target": [
                4,
                4
              ]
            }
          },
          "sgfFiles": {
            "9": "go-position-d81a82de08e45ee6c21f85312293ccfb0385c5dbfadee4fc57181be284954bbd.sgf",
            "13": "go-position-b23468fb30d7df66a93ca7ed3b0877434b23fbe8a40a6c4f7b20c180fdc5ff06.sgf",
            "19": "go-position-61e424de5dd4448aa73a52458ba97872651fe998d28b75915f3b557dc0899ec3.sgf"
          }
        },
        {
          "label": "例子 3",
          "number": 3,
          "anchor": "",
          "pendingTargets": [
            13,
            19
          ],
          "positionRef": "p-b8a3929a-a8df-4d1c-b9fa-29ebe73b0a2a",
          "solutions": {
            "9": {
              "mode": "play",
              "target": [
                4,
                4
              ]
            }
          },
          "sgfFiles": {
            "9": "go-position-83bb6e155e621534c3cf38fb6255d95a1a58a9cf0f308e4b5e438ef03a9d2494.sgf",
            "13": "go-position-60f13bc3a26b73d34fde65c19a258a3a2368560d2575fc25914d2113ee5b78ad.sgf",
            "19": "go-position-03dc88d5f4f7b920bcaf56790c227f993a1084fc004eeb2dbecbcbcc531b7d39.sgf"
          }
        }
      ]
    },
    {
      "label": "边上提一子",
      "hint": "先找圈出的白棋串，再找它上下左右紧挨着的空点。",
      "examples": [
        {
          "label": "例子一",
          "number": 1,
          "anchor": "top",
          "solutions": {
            "9": {
              "target": [
                0,
                4
              ],
              "move": [
                0,
                3
              ],
              "count": 1
            },
            "13": {
              "target": [
                0,
                6
              ],
              "move": [
                0,
                5
              ],
              "count": 1
            },
            "19": {
              "target": [
                0,
                9
              ],
              "move": [
                0,
                8
              ],
              "count": 1
            }
          },
          "positionRef": "p-9eec1701-9c25-4df6-8da1-3f86e7c25606",
          "sgfFiles": {
            "9": "go-position-5449dcd52c0e917c39dcdfadc9a8a513759cf9df2d33fbcac10511a1f70bad9a.sgf",
            "13": "go-position-062a8a156805729e55d78083ed29728fb52a1f7d54d3b583d5507d8212601247.sgf",
            "19": "go-position-98c7d5ae890ccecc0ac7b0cc2e8059485267f97f8bf434dfc2c3ad9a16754a7f.sgf"
          }
        },
        {
          "label": "例子 2",
          "number": 2,
          "anchor": "top",
          "pendingTargets": [
            13,
            19
          ],
          "positionRef": "p-d07a3711-3ca0-456f-bed3-94a4fe7d068e",
          "solutions": {
            "9": {
              "mode": "play",
              "target": [
                0,
                4
              ]
            }
          },
          "sgfFiles": {
            "9": "go-position-e723400b8f733e4f9409ec82bb29c546acbb48537f70c721ef96df81689bab2f.sgf",
            "13": "go-position-70f22abd6936a903f9b9e744c42f1e3211dfb5bcd943799a4a9efc0fefdfdf9f.sgf",
            "19": "go-position-fc6253a129e380bc8b6d037556515764262aacd3ccbcf58a35aef4149e3fbdc6.sgf"
          }
        },
        {
          "label": "例子 3",
          "number": 3,
          "anchor": "top",
          "pendingTargets": [
            13,
            19
          ],
          "positionRef": "p-bfc997fc-355f-4d09-856d-3f6a5a12a107",
          "solutions": {
            "9": {
              "mode": "play",
              "target": [
                0,
                4
              ]
            }
          },
          "sgfFiles": {
            "9": "go-position-98966b182c2823bbeb9bae926deb56cb8b54b63d143ee787d4f8dbb0cf0e2af9.sgf",
            "13": "go-position-2ad4bf0ff751fca661347fe50dcd086727de6b601f01541d61f2d7bb8fc0e896.sgf",
            "19": "go-position-17b21e56dfdecace12fdaca0fb5e18791f9f9b8719458362696df7d76e5c60ab.sgf"
          }
        }
      ]
    },
    {
      "label": "角上提一子",
      "hint": "先找圈出的白棋串，再找它上下左右紧挨着的空点。",
      "examples": [
        {
          "label": "例子一",
          "number": 1,
          "anchor": "top-left",
          "solutions": {
            "9": {
              "target": [
                0,
                0
              ],
              "move": [
                1,
                0
              ],
              "count": 1
            },
            "13": {
              "target": [
                0,
                0
              ],
              "move": [
                1,
                0
              ],
              "count": 1
            },
            "19": {
              "target": [
                0,
                0
              ],
              "move": [
                1,
                0
              ],
              "count": 1
            }
          },
          "positionRef": "p-97fce324-c496-478d-b464-62b595409680",
          "sgfFiles": {
            "9": "go-position-09e053b81ac3ac1982748bbc208bc3c6173ceabf3554aee7b44bebc969e2206c.sgf",
            "13": "go-position-232353379eecbc8a7a734e0e7ad5d03d6be9b704e6b89f8a26b01d613100caf6.sgf",
            "19": "go-position-cf1b14089566463e3d270eb65872e5d035e260aab5ffc314a2d8f94c82832bb0.sgf"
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
          "positionRef": "p-51eebbc3-d4a9-49b9-a366-9d8d94b17115",
          "solutions": {
            "9": {
              "mode": "play",
              "target": [
                0,
                0
              ]
            }
          },
          "sgfFiles": {
            "9": "go-position-25416ab4b59f8048c1c31907715303f48e0ebcdf1691c73a8f32d12b295dcaeb.sgf",
            "13": "go-position-d97042fa66c727b25707bf8f5e818d8f22ee64358292253db78feebb794c6602.sgf",
            "19": "go-position-19ed56ee2b50a14056e24ca7b42ec08ce746674e47fce257c1c5a1f48754cf8b.sgf"
          }
        }
      ]
    },
    {
      "label": "提棋串",
      "hint": "先找圈出的白棋串，再找它上下左右紧挨着的空点。",
      "examples": [
        {
          "label": "例子一",
          "number": 1,
          "solutions": {
            "9": {
              "target": [
                4,
                4
              ],
              "move": [
                4,
                6
              ],
              "count": 2
            },
            "13": {
              "target": [
                6,
                6
              ],
              "move": [
                6,
                8
              ],
              "count": 2
            },
            "19": {
              "target": [
                9,
                9
              ],
              "move": [
                9,
                11
              ],
              "count": 2
            }
          },
          "positionRef": "p-f69888e6-e81c-4b75-85eb-76b32ff6de7f",
          "sgfFiles": {
            "9": "go-position-1d8b4f7cd14dee3cbd67c392247af81fd95445d505251f0e4be6d1b49e7ef494.sgf",
            "13": "go-position-276e05a86d5ac36f2eceeed542211a77ddb2aad628f8b662c4851fb8abb3d26a.sgf",
            "19": "go-position-e28436e5581440383538cd2c7715aeca9f1cc78eb46b7d89d8323913c2260bae.sgf"
          }
        },
        {
          "label": "例子 2",
          "number": 2,
          "anchor": "",
          "pendingTargets": [
            13,
            19
          ],
          "positionRef": "p-7c9607ff-f884-4fe4-8595-8b4b42fa91d5",
          "solutions": {
            "9": {
              "mode": "play",
              "target": [
                4,
                3
              ]
            }
          },
          "sgfFiles": {
            "9": "go-position-c5216b5a25ddfd16c6482ebcd852fb4d4c38f254c1be8cccd5fc4fece040ea39.sgf",
            "13": "go-position-a8f74d472d8a1a2a4ef2f765c51880db27a1b0889a41f4e1f1ee6d3a19aaa323.sgf",
            "19": "go-position-83d8f683210a8e573cbedb3003c47da6b432512dad41a132e2b36b00ac1dfe73.sgf"
          }
        },
        {
          "label": "例子 3",
          "number": 3,
          "anchor": "",
          "pendingTargets": [
            13,
            19
          ],
          "positionRef": "p-ec46c2d1-a0d6-45d8-aac6-e077d70c90a7",
          "solutions": {
            "9": {
              "mode": "play",
              "target": [
                3,
                4
              ]
            }
          },
          "sgfFiles": {
            "9": "go-position-9b879bc0a8079fc92eb17193cca160010ecd31ecb28c2a7d060b4c8e04f8179e.sgf",
            "13": "go-position-68438fb875d610d6d32aeae3bb4adbc5fda01383366101a6f0877fea2d55115f.sgf",
            "19": "go-position-be0204d19ef60ea095f4846d1745f6045f044c7875e7780b4d7da4905ea32f32.sgf"
          }
        },
        {
          "label": "例子 4",
          "number": 4,
          "anchor": "",
          "pendingTargets": [
            13,
            19
          ],
          "positionRef": "p-602dc89f-4b2b-4db4-8729-36e75c420e65",
          "solutions": {
            "9": {
              "mode": "play",
              "target": [
                4,
                3
              ]
            }
          },
          "sgfFiles": {
            "9": "go-position-ae8d1ec29863503a934f84eb5565a9da997461b1f707bc6f0a44720d20260130.sgf",
            "13": "go-position-194ce050f6dab19af5698c62c3b7c09ad82dae245f0c4df4c4436560666fafce.sgf",
            "19": "go-position-63f198f19a4c0aec0cc125c648a9fa3896d7b03a227578381c0c317a0b01727b.sgf"
          }
        }
      ]
    }
  ],
  "format": "sgf-positions-v2"
};
