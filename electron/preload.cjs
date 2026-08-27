const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('damFloodApp', Object.freeze({
  productName: 'Dam Flood Prevention System',
  apiClient: true,
}));
