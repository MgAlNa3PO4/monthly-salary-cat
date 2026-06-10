/**
 * 预加载脚本 — 渲染进程与主进程的安全通信桥梁
 *
 * 通过 contextBridge 暴露有限 API 给渲染进程的 window.electronAPI
 */

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    /**
     * 移动桌面宠物窗口
     *
     * 在拖拽时由渲染进程调用，发送像素级偏移量给主进程。
     * 主进程移动整个 Electron 窗口，实现宠物在桌面上的自由移动。
     *
     * @param {number} deltaX - X 方向偏移量（正=右移，负=左移）
     * @param {number} deltaY - Y 方向偏移量（正=下移，负=上移）
     */
    moveWindow: (deltaX, deltaY) => {
        ipcRenderer.send('move-window', deltaX, deltaY);
    },

    /**
     * 开始拖拽 —— 通知主进程进入光标跟随模式
     *
     * 主进程会记录抓取点偏移并开始每帧把窗口贴到光标，
     * 实现 DPI 安全、完美跟手的拖拽。
     */
    dragStart: () => {
        ipcRenderer.send('drag-start');
    },

    /**
     * 结束拖拽 —— 通知主进程停止光标跟随
     */
    dragEnd: () => {
        ipcRenderer.send('drag-end');
    },

    /**
     * 重置窗口到默认位置（屏幕右下角）
     */
    resetWindowPosition: () => {
        ipcRenderer.send('reset-window-position');
    },

    /**
     * 退出程序
     */
    quitApp: () => {
        ipcRenderer.send('quit-app');
    },
});
