// Generated from contracts/artifacts/src/EbbVault.sol/EbbVault.json
export const ebbVaultAbi = [
  {
    "inputs": [
      {
        "internalType": "address",
        "name": "_book",
        "type": "address"
      },
      {
        "internalType": "address",
        "name": "_usdc",
        "type": "address"
      },
      {
        "internalType": "uint128",
        "name": "_minSliceWei",
        "type": "uint128"
      }
    ],
    "stateMutability": "nonpayable",
    "type": "constructor"
  },
  {
    "inputs": [],
    "name": "FillBelowMinOut",
    "type": "error"
  },
  {
    "inputs": [],
    "name": "InsufficientGas",
    "type": "error"
  },
  {
    "inputs": [],
    "name": "NotOwner",
    "type": "error"
  },
  {
    "inputs": [],
    "name": "NothingToWithdraw",
    "type": "error"
  },
  {
    "inputs": [],
    "name": "OrderNotActive",
    "type": "error"
  },
  {
    "inputs": [],
    "name": "Reentrancy",
    "type": "error"
  },
  {
    "inputs": [],
    "name": "SizeTooLarge",
    "type": "error"
  },
  {
    "inputs": [],
    "name": "SliceBelowMinimum",
    "type": "error"
  },
  {
    "inputs": [],
    "name": "SliceNotAligned",
    "type": "error"
  },
  {
    "inputs": [
      {
        "internalType": "uint64",
        "name": "nextExecAt",
        "type": "uint64"
      }
    ],
    "name": "SliceNotDue",
    "type": "error"
  },
  {
    "inputs": [],
    "name": "TotalBelowSlice",
    "type": "error"
  },
  {
    "inputs": [],
    "name": "TotalNotAligned",
    "type": "error"
  },
  {
    "inputs": [],
    "name": "TransferFailed",
    "type": "error"
  },
  {
    "inputs": [],
    "name": "UnexpectedEther",
    "type": "error"
  },
  {
    "inputs": [],
    "name": "ZeroFloor",
    "type": "error"
  },
  {
    "inputs": [],
    "name": "ZeroInterval",
    "type": "error"
  },
  {
    "anonymous": false,
    "inputs": [
      {
        "indexed": true,
        "internalType": "uint256",
        "name": "id",
        "type": "uint256"
      },
      {
        "indexed": false,
        "internalType": "uint128",
        "name": "monReturned",
        "type": "uint128"
      },
      {
        "indexed": false,
        "internalType": "uint128",
        "name": "usdcReturned",
        "type": "uint128"
      }
    ],
    "name": "OrderCancelled",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [
      {
        "indexed": true,
        "internalType": "uint256",
        "name": "id",
        "type": "uint256"
      },
      {
        "indexed": true,
        "internalType": "address",
        "name": "owner",
        "type": "address"
      },
      {
        "indexed": false,
        "internalType": "uint128",
        "name": "total",
        "type": "uint128"
      },
      {
        "indexed": false,
        "internalType": "uint128",
        "name": "sliceSize",
        "type": "uint128"
      },
      {
        "indexed": false,
        "internalType": "uint64",
        "name": "interval",
        "type": "uint64"
      },
      {
        "indexed": false,
        "internalType": "uint128",
        "name": "floorPrice",
        "type": "uint128"
      }
    ],
    "name": "OrderCreated",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [
      {
        "indexed": true,
        "internalType": "uint256",
        "name": "id",
        "type": "uint256"
      },
      {
        "indexed": false,
        "internalType": "uint128",
        "name": "usdc",
        "type": "uint128"
      }
    ],
    "name": "ProceedsWithdrawn",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [
      {
        "indexed": true,
        "internalType": "uint256",
        "name": "id",
        "type": "uint256"
      },
      {
        "indexed": false,
        "internalType": "uint128",
        "name": "monSold",
        "type": "uint128"
      },
      {
        "indexed": false,
        "internalType": "uint128",
        "name": "usdcReceived",
        "type": "uint128"
      },
      {
        "indexed": false,
        "internalType": "uint256",
        "name": "avgPriceE18",
        "type": "uint256"
      },
      {
        "indexed": false,
        "internalType": "uint128",
        "name": "remaining",
        "type": "uint128"
      }
    ],
    "name": "SliceFilled",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [
      {
        "indexed": true,
        "internalType": "uint256",
        "name": "id",
        "type": "uint256"
      },
      {
        "indexed": false,
        "internalType": "uint8",
        "name": "reasonCode",
        "type": "uint8"
      }
    ],
    "name": "SliceSkipped",
    "type": "event"
  },
  {
    "inputs": [],
    "name": "book",
    "outputs": [
      {
        "internalType": "address",
        "name": "",
        "type": "address"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "uint256",
        "name": "id",
        "type": "uint256"
      }
    ],
    "name": "cancel",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "uint128",
        "name": "sliceSize",
        "type": "uint128"
      },
      {
        "internalType": "uint64",
        "name": "interval",
        "type": "uint64"
      },
      {
        "internalType": "uint128",
        "name": "floorPrice",
        "type": "uint128"
      }
    ],
    "name": "createOrder",
    "outputs": [
      {
        "internalType": "uint256",
        "name": "id",
        "type": "uint256"
      }
    ],
    "stateMutability": "payable",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "uint256",
        "name": "id",
        "type": "uint256"
      }
    ],
    "name": "executeSlice",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "uint256",
        "name": "id",
        "type": "uint256"
      }
    ],
    "name": "getOrder",
    "outputs": [
      {
        "components": [
          {
            "internalType": "address",
            "name": "owner",
            "type": "address"
          },
          {
            "internalType": "uint128",
            "name": "totalSize",
            "type": "uint128"
          },
          {
            "internalType": "uint128",
            "name": "remaining",
            "type": "uint128"
          },
          {
            "internalType": "uint128",
            "name": "sliceSize",
            "type": "uint128"
          },
          {
            "internalType": "uint128",
            "name": "floorPrice",
            "type": "uint128"
          },
          {
            "internalType": "uint128",
            "name": "proceeds",
            "type": "uint128"
          },
          {
            "internalType": "uint128",
            "name": "sold",
            "type": "uint128"
          },
          {
            "internalType": "uint128",
            "name": "received",
            "type": "uint128"
          },
          {
            "internalType": "uint64",
            "name": "interval",
            "type": "uint64"
          },
          {
            "internalType": "uint64",
            "name": "nextExecAt",
            "type": "uint64"
          },
          {
            "internalType": "uint32",
            "name": "slicesDone",
            "type": "uint32"
          },
          {
            "internalType": "uint32",
            "name": "slicesSkipped",
            "type": "uint32"
          },
          {
            "internalType": "bool",
            "name": "active",
            "type": "bool"
          }
        ],
        "internalType": "struct EbbVault.Order",
        "name": "",
        "type": "tuple"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "address",
        "name": "account",
        "type": "address"
      }
    ],
    "name": "getOrdersOf",
    "outputs": [
      {
        "internalType": "uint256[]",
        "name": "",
        "type": "uint256[]"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "minSliceWei",
    "outputs": [
      {
        "internalType": "uint128",
        "name": "",
        "type": "uint128"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "nextOrderId",
    "outputs": [
      {
        "internalType": "uint256",
        "name": "",
        "type": "uint256"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "uint256",
        "name": "",
        "type": "uint256"
      }
    ],
    "name": "orders",
    "outputs": [
      {
        "internalType": "address",
        "name": "owner",
        "type": "address"
      },
      {
        "internalType": "uint128",
        "name": "totalSize",
        "type": "uint128"
      },
      {
        "internalType": "uint128",
        "name": "remaining",
        "type": "uint128"
      },
      {
        "internalType": "uint128",
        "name": "sliceSize",
        "type": "uint128"
      },
      {
        "internalType": "uint128",
        "name": "floorPrice",
        "type": "uint128"
      },
      {
        "internalType": "uint128",
        "name": "proceeds",
        "type": "uint128"
      },
      {
        "internalType": "uint128",
        "name": "sold",
        "type": "uint128"
      },
      {
        "internalType": "uint128",
        "name": "received",
        "type": "uint128"
      },
      {
        "internalType": "uint64",
        "name": "interval",
        "type": "uint64"
      },
      {
        "internalType": "uint64",
        "name": "nextExecAt",
        "type": "uint64"
      },
      {
        "internalType": "uint32",
        "name": "slicesDone",
        "type": "uint32"
      },
      {
        "internalType": "uint32",
        "name": "slicesSkipped",
        "type": "uint32"
      },
      {
        "internalType": "bool",
        "name": "active",
        "type": "bool"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "address",
        "name": "",
        "type": "address"
      },
      {
        "internalType": "uint256",
        "name": "",
        "type": "uint256"
      }
    ],
    "name": "ordersOf",
    "outputs": [
      {
        "internalType": "uint256",
        "name": "",
        "type": "uint256"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "usdc",
    "outputs": [
      {
        "internalType": "address",
        "name": "",
        "type": "address"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "uint256",
        "name": "id",
        "type": "uint256"
      }
    ],
    "name": "withdrawProceeds",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "stateMutability": "payable",
    "type": "receive"
  }
] as const;
