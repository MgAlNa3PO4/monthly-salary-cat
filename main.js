/**
 * 月薪喵 — Electron 主进程（重构版）
 *
 * 设计原则：
 *   1. 单实例锁 —— 永远只有一只猫，杜绝多窗口互相打架。
 *   2. 拖拽完全由主进程负责 —— 用 screen.getCursorScreenPoint() 读取
 *      光标的绝对位置来定位窗口。该坐标与 setPosition 同为逻辑像素，
 *      在任意 DPI 缩放下都一致，不会被放大，也不存在反馈循环，
 *      因此绝不会出现"飘走 / 反向 / 消失"。
 *   3. 渲染进程只负责：通知按下/松开、区分点击与拖拽、播放动画。
 */

const { app, BrowserWindow, Tray, Menu, nativeImage, screen, ipcMain } = require('electron');
const path = require('path');

// ================================================================
//  单实例锁 —— 防止重复启动导致多只猫
// ================================================================
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
    // 已经有一只猫在跑了，当前这次启动直接退出
    app.quit();
} else {
    // 再次启动时，把已有的猫显示出来
    app.on('second-instance', () => {
        if (mainWindow) {
            if (mainWindow.isMinimized()) mainWindow.restore();
            mainWindow.show();
            mainWindow.focus();
        }
    });

    app.on('ready', start);
}

// 全局引用
let mainWindow = null;
let tray = null;

// 宠物窗口尺寸（额外高度留给气泡）
const PET_WIDTH = 160;
const PET_HEIGHT = 200;

// ================================================================
//  创建宠物窗口
// ================================================================
function createWindow() {
    const primary = screen.getPrimaryDisplay();
    const { width: screenWidth, height: screenHeight } = primary.workAreaSize;

    // 默认位置：屏幕右下角
    const defaultX = screenWidth - PET_WIDTH - 20;
    const defaultY = screenHeight - PET_HEIGHT - 20;

    mainWindow = new BrowserWindow({
        width: PET_WIDTH,
        height: PET_HEIGHT,
        x: defaultX,
        y: defaultY,

        transparent: true,
        frame: false,
        backgroundColor: '#00000000',

        alwaysOnTop: true,
        skipTaskbar: false,
        focusable: true,

        resizable: false,
        maximizable: false,
        minimizable: true,
        fullscreenable: false,

        hasShadow: false,
        thickFrame: false,
        useContentSize: true,

        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            preload: path.join(__dirname, 'preload.js'),
            devTools: true,
        },
    });

    mainWindow.loadFile(path.join(__dirname, 'index.html'));
    mainWindow.setAlwaysOnTop(true, 'floating');

    mainWindow.on('closed', () => {
        stopDrag();
        mainWindow = null;
    });

    mainWindow.on('blur', () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.setAlwaysOnTop(true, 'floating');
        }
    });

    console.log('🐱 月薪喵窗口已创建 @ (' + defaultX + ', ' + defaultY + ')');
}

// ================================================================
//  位置工具
// ================================================================

/** 把窗口移到屏幕右下角默认位置 */
function moveToDefault() {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const { width, height } = screen.getPrimaryDisplay().workAreaSize;
    mainWindow.setPosition(width - PET_WIDTH - 20, height - PET_HEIGHT - 20);
}

/** 把坐标限制在屏幕工作区内，保证猫不会跑出可见范围 */
function clampToScreen(x, y) {
    const { width, height } = screen.getPrimaryDisplay().workAreaSize;
    return {
        x: Math.max(0, Math.min(x, width - PET_WIDTH)),
        y: Math.max(0, Math.min(y, height - PET_HEIGHT)),
    };
}

// ================================================================
//  拖拽 —— 主进程光标跟随（核心，DPI 安全）
// ================================================================
//
//   按下瞬间：记录"光标相对窗口左上角的抓取偏移"。
//   拖拽期间：每帧把窗口移到 (当前光标 - 抓取偏移)，
//             使抓取点始终贴着光标 → 完美跟手，方向绝不反。

let dragInterval = null;
let grabOffsetX = 0;
let grabOffsetY = 0;

function stopDrag() {
    if (dragInterval) {
        clearInterval(dragInterval);
        dragInterval = null;
    }
}

ipcMain.on('drag-start', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;

    const cursor = screen.getCursorScreenPoint();   // 逻辑像素
    const [winX, winY] = mainWindow.getPosition();  // 逻辑像素
    grabOffsetX = cursor.x - winX;
    grabOffsetY = cursor.y - winY;

    stopDrag();
    dragInterval = setInterval(() => {
        if (!mainWindow || mainWindow.isDestroyed()) {
            stopDrag();
            return;
        }
        const p = screen.getCursorScreenPoint();
        const pos = clampToScreen(p.x - grabOffsetX, p.y - grabOffsetY);
        mainWindow.setPosition(Math.round(pos.x), Math.round(pos.y));
    }, 16); // ≈60fps
});

ipcMain.on('drag-end', () => {
    stopDrag();
});

// ================================================================
//  自动走动 —— 仍用增量（数值很小，且为逻辑像素，安全）
// ================================================================
ipcMain.on('move-window', (event, deltaX, deltaY) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const [x, y] = mainWindow.getPosition();
    const pos = clampToScreen(x + deltaX, y + deltaY);
    mainWindow.setPosition(Math.round(pos.x), Math.round(pos.y));
});

// ================================================================
//  其它 IPC
// ================================================================
ipcMain.on('reset-window-position', () => {
    stopDrag();
    moveToDefault();
    console.log('🐱 窗口已重置到默认位置');
});

ipcMain.on('quit-app', () => {
    app.isQuitting = true;
    app.quit();
});

// ================================================================
//  系统托盘
// ================================================================
function createTray() {
    try {
        const icon = nativeImage.createFromDataURL(
            'data:image/png;base64,' +
            'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAA' +
            'S0lEQVQ4T2NkoBAwUqifgXoGjBowasAABwE1vWDgGwCxBxCz' +
            'ALE3ENsDsS4Q/wdiQyAOA+IcIBYA4m9ALAHERUCcA8RcQPwN' +
            'iP8D8Q8gfgfE74B4gBoAgOFXFwHLEbgAAAAASUVORK5CYII='
        );
        tray = new Tray(icon.resize({ width: 16, height: 16 }));

        const contextMenu = Menu.buildFromTemplate([
            {
                label: '🐱 显示月薪喵',
                click: () => { if (mainWindow) { mainWindow.show(); mainWindow.focus(); } },
            },
            {
                label: '🔄 重置位置',
                click: () => { moveToDefault(); if (mainWindow) mainWindow.show(); },
            },
            { type: 'separator' },
            {
                label: '🚶 切换走动',
                click: () => {
                    if (mainWindow) {
                        mainWindow.webContents.executeJavaScript(
                            'if(typeof toggleAutoWalk === "function") toggleAutoWalk();'
                        );
                    }
                },
            },
            { type: 'separator' },
            {
                label: '❌ 退出',
                click: () => { app.isQuitting = true; app.quit(); },
            },
        ]);

        tray.setToolTip('月薪喵 — 桌面宠物');
        tray.setContextMenu(contextMenu);
        tray.on('double-click', () => {
            if (mainWindow) { mainWindow.show(); mainWindow.focus(); }
        });
    } catch (err) {
        console.warn('⚠ 系统托盘创建失败:', err.message);
    }
}

// ================================================================
//  启动
// ================================================================
function start() {
    createWindow();
    createTray();

    console.log('🐱 月薪喵已启动 — 拖拽移动 / 点击互动 / 右键菜单');
}

app.on('window-all-closed', () => {
    if (!tray) app.quit();
});

app.on('before-quit', () => {
    stopDrag();
    if (tray) {
        tray.destroy();
        tray = null;
    }
});
