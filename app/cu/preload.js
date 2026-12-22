const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    // Project management
    getProjects: () => ipcRenderer.invoke('get-projects'),
    selectProjectsFolder: () => ipcRenderer.invoke('select-projects-folder'),
    readProject: (path) => ipcRenderer.invoke('read-project', path),
    writeProject: (data) => ipcRenderer.invoke('write-project', data),
    checkCapCutRunning: () => ipcRenderer.invoke('check-capcut-running'),
    downloadUrl: (url) => ipcRenderer.invoke('download-url', url),

    // Security
    verifyPassword: (password) => ipcRenderer.invoke('verify-password', password),
    storeApiKey: (key) => ipcRenderer.invoke('store-api-key', key),
    getApiKey: () => ipcRenderer.invoke('get-api-key'),
    removeApiKey: () => ipcRenderer.invoke('remove-api-key'),

    // Auto-update
    getAppVersion: () => ipcRenderer.invoke('get-app-version'),
    checkForUpdate: () => ipcRenderer.invoke('check-for-update'),
    downloadUpdate: (url, filename) => ipcRenderer.invoke('download-update', { url, filename }),
    openUpdateFile: (filePath) => ipcRenderer.invoke('open-update-file', filePath),
    onDownloadProgress: (callback) => {
        ipcRenderer.on('update-download-progress', (event, data) => callback(data));
    },

    // App control
    restartApp: () => ipcRenderer.invoke('restart-app')
});
