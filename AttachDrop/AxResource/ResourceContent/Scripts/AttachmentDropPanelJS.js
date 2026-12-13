/*
 * AttachmentDrop - drag & drop attachments for D365 Finance & Operations.
 * SCRIPT VERSION 13  (preview viewer on double-click / "Preview", "Download all" as one zip)
 *
 * Every supported form gets one (invisible) AttachmentDrop control.
 * One shared manager per browser tab listens for files being dragged over the page:
 *   - while files are dragged over the window, the "Attachments" panel slides in from the side:
 *       LTR languages (English ...)  -> right side
 *       RTL languages (Arabic ...)   -> left side
 *   - the panel shows the selected record, a drop area with "Browse files", and the record's current
 *     attachments (Files (n)) with Open / Download / Delete in the "..." menu;
 *   - dropping files on the panel uploads them to the selected record; progress shows in the list,
 *     and the list refreshes by itself when the upload is done;
 *   - after a drop the panel stays open (and follows the selected record) until X or Esc;
 *     if the drag is cancelled, the panel closes again;
 *   - you can drag & drop again at any time: new drops are queued after the current ones;
 *   - a small tab on the screen edge (same side as the panel) shows or hides the panel at any time,
 *     so the user can open it to see/add attachments without dragging, and close it again;
 *   - double-click a file (or "..." > Preview) to preview it in a viewer in the middle of the screen:
 *     PDF, images and text files show inside; other types show a card with Download.
 *     Arrows / keyboard arrows move between the record's files, Esc closes the viewer;
 *   - "Download all" next to Files (n) downloads all the record's files in one zip.
 */
(function () {
    'use strict';

    var SCRIPT_VERSION = 13;
    window.AttachDropVersion = SCRIPT_VERSION;
    if (window.console && console.info) { console.info('AttachDrop script v' + SCRIPT_VERSION + ' loaded'); }

    var CALL_TIMEOUT_MS = 60000;      // one server round trip; after this the call is marked as failed
    var HIDE_AFTER_DRAG_MS = 450;     // dragover stopped firing -> the drag left the window or ended
    var HIDE_AFTER_LEAVE_MS = 120;    // dragleave with no new element -> probably left the window
    var REFRESH_AFTER_CLICK_MS = 700; // the user clicked/moved in the page -> re-read the selected record
    var MESSAGE_MS = 7000;
    var WATCH_MS = 1000;              // how often the edge tab checks whether the page supports attachments
    var RTL_LANGUAGES = ['ar', 'he', 'fa', 'ur', 'ps', 'yi', 'dv', 'ku', 'sd', 'ug'];
    var PREVIEW_IMAGE = ['png', 'jpg', 'jpeg', 'gif', 'bmp', 'webp', 'svg'];
    var PREVIEW_TEXT = ['txt', 'csv', 'log', 'xml', 'json', 'md'];
    var TEXT_PREVIEW_MAX = 512000;    // characters of a text file shown in the viewer
    var PREVIEW_CACHE = 6;            // previews kept in memory, so moving back and forth is instant

    // ------------------------------------------------------------------ texts

    var STRINGS = {
        en: {
            title: 'Attachments',
            close: 'Close',
            show: 'Show attachments',
            hide: 'Hide attachments',
            loading: 'Loading…',
            selected: 'Selected {0}',
            section: '{0} attachments',
            drop: 'Drop files here',
            dropNow: 'Release to attach',
            or: 'or',
            browse: 'Browse files',
            hint: 'Files attach to the selected {0}',
            files: 'Files ({0})',
            noFiles: 'No attachments yet.',
            cantAttach: 'Can’t attach here',
            noTarget: 'Attachments are not available on this page.',
            preview: 'Preview',
            previewHint: 'Double-click to preview',
            download: 'Download',
            downloadAll: 'Download all',
            preparing: 'Preparing {0} files…',
            del: 'Delete',
            counter: '{0} of {1}',
            navHint: 'use ← → to move between files',
            added: 'Added {0} by {1}',
            loadingPreview: 'Loading preview…',
            noPreview: 'This file type can’t be previewed here.',
            tooLarge: 'This file is too large to preview ({0}).',
            previewFailed: 'The preview could not be loaded.',
            prev: 'Previous file',
            next: 'Next file',
            more: 'More options',
            confirmDel: 'Delete the attachment “{0}”?',
            waiting: 'Waiting… ({0})',
            uploading: 'Uploading… {0}%',
            attached: 'Attached',
            failed: 'Upload failed',
            dismiss: 'Remove from list',
            openFailed: 'The file could not be downloaded.',
            record: 'record'
        },
        ar: {
            title: 'المرفقات',
            close: 'إغلاق',
            show: 'إظهار المرفقات',
            hide: 'إخفاء المرفقات',
            loading: 'جارٍ التحميل…',
            selected: 'السجل المحدد ({0})',
            section: 'مرفقات {0}',
            drop: 'أفلت الملفات هنا',
            dropNow: 'أفلت للإرفاق',
            or: 'أو',
            browse: 'استعراض الملفات',
            hint: 'سيتم إرفاق الملفات بالسجل المحدد',
            files: 'الملفات ({0})',
            noFiles: 'لا توجد مرفقات بعد.',
            cantAttach: 'لا يمكن الإرفاق هنا',
            noTarget: 'المرفقات غير متاحة في هذه الصفحة.',
            preview: 'معاينة',
            previewHint: 'انقر نقرًا مزدوجًا للمعاينة',
            download: 'تنزيل',
            downloadAll: 'تنزيل الكل',
            preparing: 'جارٍ تجهيز {0} ملفات…',
            del: 'حذف',
            counter: '{0} من {1}',
            navHint: 'استخدم ← → للتنقل بين الملفات',
            added: 'أضيف في {0} بواسطة {1}',
            loadingPreview: 'جارٍ تحميل المعاينة…',
            noPreview: 'لا يمكن معاينة هذا النوع من الملفات هنا.',
            tooLarge: 'الملف كبير جدًا للمعاينة ({0}).',
            previewFailed: 'تعذّر تحميل المعاينة.',
            prev: 'الملف السابق',
            next: 'الملف التالي',
            more: 'خيارات أخرى',
            confirmDel: 'هل تريد حذف المرفق “{0}”؟',
            waiting: 'في الانتظار… ({0})',
            uploading: 'جارٍ الرفع… {0}%',
            attached: 'تم الإرفاق',
            failed: 'فشل الرفع',
            dismiss: 'إزالة من القائمة',
            openFailed: 'تعذّر تنزيل الملف.',
            record: 'السجل'
        }
    };

    // ------------------------------------------------------------------ helpers

    function hasFiles(e) {
        var dt = e.dataTransfer;
        if (!dt || !dt.types) { return false; }
        for (var i = 0; i < dt.types.length; i++) {
            if (dt.types[i] === 'Files') { return true; }
        }
        return false;
    }

    function isVisible(el) {
        return !!el && document.body.contains(el) && el.getClientRects().length > 0;
    }

    function parseResult(result) {
        if (result && typeof result === 'object') { return result; }
        if (typeof result === 'string' && result) {
            try { return JSON.parse(result); } catch (ex) { return { ok: false, message: result }; }
        }
        return { ok: false, message: 'No answer from the server.' };
    }

    function blobToBase64(blob) {
        return new Promise(function (resolve, reject) {
            var reader = new FileReader();
            reader.onload = function () {
                var s = reader.result || '';
                resolve(s.substring(s.indexOf(',') + 1));
            };
            reader.onerror = function () { reject(reader.error || new Error('Could not read the file.')); };
            reader.readAsDataURL(blob);
        });
    }

    function formatSize(bytes) {
        if (bytes < 1024) { return bytes + ' B'; }
        if (bytes < 1048576) { return (bytes / 1024).toFixed(0) + ' KB'; }
        return (bytes / 1048576).toFixed(1) + ' MB';
    }

    function extOf(name) {
        var i = (name || '').lastIndexOf('.');
        return i > 0 ? name.substring(i + 1).toLowerCase() : '';
    }

    function previewKind(ext) {
        if (ext === 'pdf') { return 'pdf'; }
        if (PREVIEW_IMAGE.indexOf(ext) >= 0) { return 'image'; }
        if (PREVIEW_TEXT.indexOf(ext) >= 0) { return 'text'; }
        return 'none';
    }

    function previewMime(ext, serverMime) {
        if (ext === 'pdf') { return 'application/pdf'; }
        if (ext === 'svg') { return 'image/svg+xml'; }
        if (PREVIEW_TEXT.indexOf(ext) >= 0) { return 'text/plain'; }
        return serverMime || 'application/octet-stream';
    }

    function base64ToBytes(b64) {
        var bin = window.atob(b64 || '');
        var bytes = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) { bytes[i] = bin.charCodeAt(i); }
        return bytes;
    }

    function langKey(lang) {
        return (lang || '').toLowerCase().indexOf('ar') === 0 ? 'ar' : 'en';
    }

    function isRtlLanguage(lang) {
        var code = (lang || '').toLowerCase().split(/[-_]/)[0];
        return RTL_LANGUAGES.indexOf(code) >= 0;
    }

    // English table labels are plural ("Customers"); the panel reads better with "customer".
    function singular(label) {
        var s = (label || '').replace(/\s+$/, '');
        var lower = s.toLowerCase();
        if (/ies$/.test(lower)) { return s.slice(0, -3) + 'y'; }
        if (/(sses|ches|shes|xes)$/.test(lower)) { return s.slice(0, -2); }
        if (/[^su]s$/.test(lower)) { return s.slice(0, -1); }
        return s;
    }

    // "Customer" -> "customer", but keep acronyms such as "VAT code".
    function lowerFirst(s) {
        if (s.length > 1 && s.charAt(1) === s.charAt(1).toLowerCase()) {
            return s.charAt(0).toLowerCase() + s.slice(1);
        }
        return s;
    }

    function topOffset() {
        var nav = document.querySelector('.navigationBar, #navigationBar, [data-dyn-role="NavigationBar"]');
        if (nav) {
            var bottom = nav.getBoundingClientRect().bottom;
            if (bottom > 20 && bottom < 120) { return Math.round(bottom); }
        }
        return 48;
    }

    // ------------------------------------------------------------------ look

    var BLUE = '#2f6fdf';
    var FONT = 'font-family:"Segoe UI","SegoeUI","Helvetica Neue",Arial,sans-serif;';

    var CSS = [
        /* light shade over the page while dragging */
        '.atd-bd{position:fixed;inset:0;z-index:2147482999;background:rgba(0,0,0,.08);',
        'opacity:0;visibility:hidden;transition:opacity .15s ease,visibility .15s;}',
        '.atd-bd.atd-open{opacity:1;visibility:visible;}',

        /* docked side panel: right for LTR, left for RTL */
        '.atd-pn{position:fixed;top:48px;bottom:0;right:0;left:auto;width:380px;max-width:calc(100vw - 24px);',
        'z-index:2147483000;background:#fff;border-left:1px solid #e1dfdd;box-shadow:-8px 0 24px rgba(0,0,0,.12);',
        'display:flex;flex-direction:column;box-sizing:border-box;' + FONT + 'font-size:14px;color:#323130;',
        'transform:translateX(105%);visibility:hidden;transition:transform .2s ease,visibility .2s;}',
        '.atd-pn.atd-rtl{right:auto;left:0;border-left:0;border-right:1px solid #e1dfdd;',
        'box-shadow:8px 0 24px rgba(0,0,0,.12);transform:translateX(-105%);}',
        '.atd-pn.atd-open{transform:none;visibility:visible;}',
        '.atd-pn *{box-sizing:border-box;}',

        '.atd-pn-head{display:flex;align-items:center;justify-content:space-between;padding:20px 20px 6px 24px;}',
        '.atd-pn.atd-rtl .atd-pn-head{padding:20px 24px 6px 20px;}',
        '.atd-pn-title{margin:0;font-size:22px;font-weight:600;line-height:1.2;}',
        '.atd-pn-x,.atd-pn-more{display:flex;align-items:center;justify-content:center;flex:none;background:none;border:0;',
        'border-radius:4px;cursor:pointer;color:#323130;padding:0;}',
        '.atd-pn-x{width:32px;height:32px;}',
        '.atd-pn-x:hover,.atd-pn-more:hover{background:#f3f2f1;}',
        '.atd-pn-x svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.4;stroke-linecap:round;}',
        '.atd-pn-body{position:relative;flex:1;overflow:auto;padding:8px 24px 24px;}',

        '.atd-pn-cap{font-size:12px;color:#605e5c;margin-top:4px;}',
        '.atd-pn-rec{font-size:17px;font-weight:600;color:' + BLUE + ';margin-top:2px;word-break:break-word;}',
        '.atd-pn-recname{font-size:13px;color:#605e5c;margin-top:2px;word-break:break-word;}',
        '.atd-pn-sec{font-size:16px;font-weight:600;margin:18px 0 10px;}',

        '.atd-pn-zone{display:flex;flex-direction:column;align-items:center;text-align:center;padding:22px 16px 20px;',
        'border:2px dashed ' + BLUE + ';border-radius:8px;background:#eef4fe;transition:background .12s,border-color .12s;}',
        '.atd-pn.atd-over .atd-pn-zone{background:#d9e6fd;border-style:solid;}',
        '.atd-pn-zicon{color:' + BLUE + ';margin-bottom:6px;}',
        '.atd-pn-zicon svg{width:46px;height:46px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round;}',
        '.atd-pn.atd-dragging .atd-arrow{animation:atd-bob 1.1s ease-in-out infinite;}',
        '@keyframes atd-bob{0%,100%{transform:translateY(1px);}50%{transform:translateY(-3px);}}',
        '.atd-pn-ztitle{font-size:17px;font-weight:600;}',
        '.atd-pn-zor{font-size:13px;color:#605e5c;margin:6px 0 10px;}',
        '.atd-pn-browse{background:#fff;color:' + BLUE + ';border:1.5px solid ' + BLUE + ';border-radius:4px;',
        'padding:6px 22px;' + FONT + 'font-size:15px;font-weight:600;cursor:pointer;}',
        '.atd-pn-browse:hover{background:#f3f7fe;}',
        '.atd-pn-hint{font-size:13px;color:#605e5c;margin-top:12px;}',
        '.atd-pn-msg{font-size:13px;color:#a4262c;margin-top:8px;}',
        '.atd-pn-msg:empty{display:none;}',

        '.atd-pn.atd-blocked .atd-pn-zone{border-color:#c8c6c4;background:#f8f8f8;}',
        '.atd-pn.atd-blocked .atd-pn-zicon{color:#a19f9d;}',
        '.atd-pn.atd-blocked .atd-pn-ztitle{color:#605e5c;}',
        '.atd-pn.atd-blocked .atd-pn-zor,.atd-pn.atd-blocked .atd-pn-browse{display:none;}',
        '.atd-pn.atd-blocked .atd-pn-hint{color:#a4262c;}',
        '.atd-pn.atd-loading .atd-pn-browse{visibility:hidden;}',

        '.atd-pn-sep{border-top:1px solid #e1dfdd;margin:20px 0 16px;}',
        '.atd-pn-files-h{font-size:16px;font-weight:600;margin-bottom:4px;}',
        '.atd-pn-list{list-style:none;margin:0;padding:0;}',
        '.atd-pn-list li{display:flex;align-items:center;gap:12px;padding:10px 2px;border-bottom:1px solid #edebe9;}',
        '.atd-pn-ic{flex:none;width:28px;height:28px;}',
        '.atd-pn-ic svg{width:28px;height:28px;display:block;}',
        '.atd-pn-fn{flex:1;min-width:0;}',
        '.atd-pn-name{display:block;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;',
        'background:none;border:0;padding:0;margin:0;text-align:start;' + FONT + 'font-size:14px;color:#323130;}',
        'button.atd-pn-name{cursor:pointer;}',
        'button.atd-pn-name:hover{color:' + BLUE + ';text-decoration:underline;}',
        '.atd-pn-meta{display:block;font-size:12px;color:#605e5c;margin-top:2px;}',
        '.atd-pn-meta:empty{display:none;}',
        '.atd-pn-more{width:28px;height:28px;}',
        '.atd-pn-more svg{width:16px;height:16px;fill:currentColor;}',
        '.atd-pn-bar{height:3px;background:#edebe9;margin-top:5px;border-radius:2px;overflow:hidden;}',
        '.atd-pn-bar i{display:block;height:100%;width:0;background:' + BLUE + ';transition:width .15s;}',
        '.atd-pn-list li.atd-ok .atd-pn-meta{color:#107c10;}',
        '.atd-pn-list li.atd-ok .atd-pn-bar i{background:#107c10;}',
        '.atd-pn-list li.atd-fail .atd-pn-meta{color:#a4262c;}',
        '.atd-pn-list li.atd-fail .atd-pn-bar i{background:#a4262c;}',
        '.atd-pn-empty{font-size:13px;color:#605e5c;padding:8px 0;}',

        '.atd-pn-menu{position:absolute;z-index:3;min-width:160px;background:#fff;border:1px solid #e1dfdd;border-radius:6px;',
        'box-shadow:0 6px 20px rgba(0,0,0,.16);padding:4px 0;}',
        '.atd-pn-menu[hidden]{display:none;}',
        '.atd-pn-menu button{display:block;width:100%;text-align:start;background:none;border:0;padding:8px 14px;',
        FONT + 'font-size:14px;color:#323130;cursor:pointer;}',
        '.atd-pn-menu button:hover{background:#f3f2f1;}',
        '.atd-pn-menu button.atd-danger{color:#a4262c;}',

        /* edge tab that shows / hides the panel */
        '.atd-tg{position:fixed;top:50%;right:0;left:auto;z-index:2147483001;width:30px;height:72px;margin-top:-36px;',
        'display:none;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:0;',
        'background:#fff;color:' + BLUE + ';border:1px solid #c8c6c4;border-right:0;border-radius:8px 0 0 8px;',
        'box-shadow:-2px 2px 8px rgba(0,0,0,.12);cursor:pointer;transition:right .2s ease,left .2s ease,background .12s;}',
        '.atd-tg.atd-show{display:flex;}',
        '.atd-tg:hover{background:#eef4fe;}',
        '.atd-tg:focus-visible{outline:2px solid ' + BLUE + ';outline-offset:1px;}',
        '.atd-tg.atd-rtl{right:auto;left:0;border-right:1px solid #c8c6c4;border-left:0;border-radius:0 8px 8px 0;',
        'box-shadow:2px 2px 8px rgba(0,0,0,.12);}',
        '.atd-tg svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round;}',

        /* file rows: select with a click, preview with a double-click */
        '.atd-pn-list li.atd-file{cursor:default;border-radius:4px;outline:none;}',
        '.atd-pn-list li.atd-file:hover{background:#faf9f8;}',
        '.atd-pn-list li.atd-file.atd-sel{background:#eef4fe;}',
        '.atd-pn-list li.atd-file:focus-visible{box-shadow:inset 0 0 0 2px ' + BLUE + ';}',
        '.atd-pn-list li.atd-file .atd-pn-name{cursor:default;}',

        /* "Download all" next to Files (n) */
        '.atd-pn-files-row{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;}',
        '.atd-pn-files-row .atd-pn-files-h{margin-bottom:0;}',
        '.atd-pn-dlall{display:inline-flex;align-items:center;gap:6px;background:none;border:0;border-radius:4px;',
        'padding:4px 6px;color:' + BLUE + ';' + FONT + 'font-size:13px;font-weight:600;cursor:pointer;white-space:nowrap;}',
        '.atd-pn-dlall:hover{background:#f3f7fe;}',
        '.atd-pn-dlall[disabled]{color:#605e5c;cursor:default;background:none;}',
        '.atd-pn-dlall svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round;}',
        '.atd-spin{display:inline-block;width:14px;height:14px;border:2px solid #c7e0f4;border-top-color:' + BLUE + ';',
        'border-radius:50%;animation:atd-spin .8s linear infinite;}',
        '@keyframes atd-spin{to{transform:rotate(360deg);}}',

        /* preview viewer */
        '.atd-vw{position:fixed;inset:0;z-index:2147483100;display:none;' + FONT + 'font-size:14px;color:#323130;}',
        '.atd-vw.atd-open{display:block;}',
        '.atd-vw *{box-sizing:border-box;}',
        '.atd-vw-bd{position:absolute;inset:0;background:rgba(32,31,30,.42);animation:atd-fade .15s ease;}',
        '@keyframes atd-fade{from{opacity:0;}to{opacity:1;}}',
        '.atd-vw-dlg{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(1040px,calc(100vw - 48px));',
        'height:calc(100vh - 64px);max-height:920px;background:#fff;border-radius:10px;box-shadow:0 20px 60px rgba(0,0,0,.35);',
        'display:flex;flex-direction:column;overflow:hidden;outline:none;animation:atd-fade .15s ease;}',
        '.atd-vw-head{display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid #edebe9;}',
        '.atd-vw-ic{flex:none;width:28px;height:28px;}',
        '.atd-vw-ic svg{width:28px;height:28px;display:block;}',
        '.atd-vw-tt{flex:1;min-width:0;}',
        '.atd-vw-name{font-size:16px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
        '.atd-vw-meta{font-size:12px;color:#605e5c;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
        '.atd-vw-btn{display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 12px;flex:none;border-radius:4px;',
        'border:1px solid #d2d0ce;background:#fff;color:#323130;' + FONT + 'font-size:13px;font-weight:600;cursor:pointer;}',
        '.atd-vw-btn:hover{background:#f3f2f1;}',
        '.atd-vw-btn.atd-icon{padding:0 8px;}',
        '.atd-vw-btn.atd-primary{background:' + BLUE + ';border-color:' + BLUE + ';color:#fff;}',
        '.atd-vw-btn.atd-primary:hover{background:#2a62c6;}',
        '.atd-vw-btn svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round;}',
        '.atd-vw-sep{flex:none;width:1px;height:24px;background:#e1dfdd;margin:0 2px;}',
        '.atd-vw-body{position:relative;flex:1;min-height:0;background:#f3f2f1;}',
        '.atd-vw-stage{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;overflow:auto;}',
        '.atd-vw-stage.atd-pdf{padding:0;}',
        '.atd-vw:not(.atd-single) .atd-vw-stage.atd-pdf{padding:0 68px;}',
        '.atd-vw-stage iframe{width:100%;height:100%;border:0;background:#f3f2f1;}',
        '.atd-vw-stage img{max-width:calc(100% - 136px);max-height:calc(100% - 48px);background:#fff;',
        'box-shadow:0 2px 10px rgba(0,0,0,.15);cursor:zoom-in;}',
        '.atd-vw-stage.atd-zoom{display:block;text-align:center;}',
        '.atd-vw-stage.atd-zoom img{max-width:none;max-height:none;margin:24px;cursor:zoom-out;}',
        '.atd-vw-stage pre{align-self:stretch;flex:1;margin:24px 68px;padding:20px;overflow:auto;background:#fff;',
        'box-shadow:0 2px 10px rgba(0,0,0,.12);white-space:pre-wrap;word-break:break-word;',
        'font:13px/1.5 Consolas,"Courier New",monospace;color:#323130;text-align:start;}',
        '.atd-vw-card{display:flex;flex-direction:column;align-items:center;gap:10px;max-width:380px;text-align:center;color:#605e5c;}',
        '.atd-vw-card .atd-vw-cardic svg{width:72px;height:72px;display:block;}',
        '.atd-vw-cardname{font-size:16px;font-weight:600;color:#323130;word-break:break-word;}',
        '.atd-vw-card .atd-vw-btn{margin-top:6px;}',
        '.atd-vw-loading{display:flex;flex-direction:column;align-items:center;gap:12px;color:#605e5c;font-size:13px;}',
        '.atd-vw-loading .atd-spin{width:32px;height:32px;border-width:3px;}',
        '.atd-vw-nav{position:absolute;top:50%;margin-top:-20px;z-index:2;width:40px;height:40px;border-radius:50%;',
        'border:1px solid #d2d0ce;background:#fff;box-shadow:0 2px 6px rgba(0,0,0,.12);display:flex;align-items:center;',
        'justify-content:center;cursor:pointer;color:#323130;padding:0;}',
        '.atd-vw-nav:hover{background:#f3f2f1;}',
        '.atd-vw-nav[disabled]{color:#c8c6c4;cursor:default;background:#fff;}',
        '.atd-vw-nav svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;}',
        '.atd-vw-prev{left:16px;}',
        '.atd-vw-next{right:16px;}',
        '.atd-vw.atd-rtl .atd-vw-prev{left:auto;right:16px;}',
        '.atd-vw.atd-rtl .atd-vw-next{right:auto;left:16px;}',
        '.atd-vw.atd-single .atd-vw-nav{display:none;}',
        '.atd-vw-foot{display:flex;align-items:center;justify-content:center;gap:10px;padding:8px;border-top:1px solid #edebe9;',
        'font-size:12px;color:#605e5c;}',
        '.atd-vw-dots{display:flex;gap:6px;}',
        '.atd-vw-dots i{width:8px;height:8px;border-radius:50%;background:#c8c6c4;cursor:pointer;}',
        '.atd-vw-dots i.atd-on{background:' + BLUE + ';}'
    ].join('');

    var ICON_CLOUD =
        '<svg viewBox="0 0 48 48" aria-hidden="true">' +
        '<path d="M16 35h-3.5a8.5 8.5 0 0 1-1.2-16.9A12 12 0 0 1 34.6 15a9.5 9.5 0 0 1 1.4 20H32"/>' +
        '<g class="atd-arrow"><path d="M24 40V23"/><path d="M18 28.5l6-6 6 6"/></g>' +
        '</svg>';

    var ICON_CLIP =
        '<svg viewBox="0 0 16 16" aria-hidden="true">' +
        '<path d="M13.5 7.6l-5.6 5.6a3 3 0 0 1-4.2-4.2l6-6a2 2 0 0 1 2.8 2.8l-5.9 5.9a1 1 0 0 1-1.4-1.4L10.6 4.9"/></svg>';

    var CHEVRON_LEFT = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3.5L5.5 8l4.5 4.5"/></svg>';
    var CHEVRON_RIGHT = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5L10.5 8 6 12.5"/></svg>';

    var ICON_DOWNLOAD =
        '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2.5v8M4.5 7.5L8 11l3.5-3.5M3 13.5h10"/></svg>';
    var ICON_TRASH =
        '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5"/></svg>';

    var ICON_CLOSE = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9"/></svg>';

    var ICON_MORE =
        '<svg viewBox="0 0 16 16" aria-hidden="true">' +
        '<circle cx="3" cy="8" r="1.3"/><circle cx="8" cy="8" r="1.3"/><circle cx="13" cy="8" r="1.3"/></svg>';

    var FILE_KINDS = [
        { exts: ['pdf'], color: '#d13438', tag: 'PDF' },
        { exts: ['doc', 'docx', 'rtf', 'odt'], color: '#2b579a', tag: 'DOC' },
        { exts: ['xls', 'xlsx', 'xlsm', 'csv', 'ods'], color: '#217346', tag: 'XLS' },
        { exts: ['ppt', 'pptx'], color: '#b7472a', tag: 'PPT' },
        { exts: ['png', 'jpg', 'jpeg', 'gif', 'bmp', 'tif', 'tiff', 'webp', 'svg'], color: '#8764b8', tag: 'IMG' },
        { exts: ['zip', 'rar', '7z'], color: '#986f0b', tag: 'ZIP' },
        { exts: ['msg', 'eml'], color: '#0f6cbd', tag: 'MSG' },
        { exts: ['txt', 'xml', 'json'], color: '#605e5c', tag: 'TXT' }
    ];

    function fileIcon(ext, kind) {
        var color = '#605e5c';
        var tag = kind === 'note' ? 'NOTE' : ((ext || '').toUpperCase().replace(/[^A-Z0-9]/g, '').substring(0, 4) || 'FILE');
        if (kind !== 'note') {
            for (var i = 0; i < FILE_KINDS.length; i++) {
                if (FILE_KINDS[i].exts.indexOf(ext) >= 0) { color = FILE_KINDS[i].color; tag = FILE_KINDS[i].tag; break; }
            }
        }
        var size = tag.length > 3 ? 5.5 : 7;
        return '<svg viewBox="0 0 32 32" aria-hidden="true">' +
            '<path d="M9 2.5h10.5l7 7V28a1.5 1.5 0 0 1-1.5 1.5H9A1.5 1.5 0 0 1 7.5 28V4A1.5 1.5 0 0 1 9 2.5z" fill="#fff" stroke="#c8c6c4"/>' +
            '<path d="M19.5 2.5v7h7" fill="none" stroke="#c8c6c4"/>' +
            '<rect x="3" y="15" width="20" height="10" rx="1.5" fill="' + color + '"/>' +
            '<text x="13" y="22.6" text-anchor="middle" font-size="' + size + '" font-weight="700" fill="#fff" ' +
            'font-family="Segoe UI,Arial,sans-serif">' + tag + '</text></svg>';
    }

    // ------------------------------------------------------------------ shared manager (one per tab)

    function createManager() {
        var m = {
            instances: [],
            panelOpen: false,
            pinned: false,       // stays open after a drop/browse until the user closes it
            dragging: false,
            current: null,
            target: null,
            targetPromise: null,
            files: [],
            pending: [],
            canDelete: false,
            lang: langKey(document.documentElement.getAttribute('lang')),
            serverLang: '',
            hideTimer: null,
            refreshTimer: null,
            msgTimer: null,
            lastDragAt: 0,
            queue: [],
            running: false,
            menuFile: null,
            selectedId: null,
            dlAllBusy: false,
            viewer: { open: false, list: [], index: 0, token: 0, url: null, inst: null },
            cache: {},
            cacheOrder: [],
            cacheRecord: '',
            previewChain: Promise.resolve(),
            els: null
        };

        function T(key) {
            var dict = STRINGS[m.lang] || STRINGS.en;
            var s = dict[key] != null ? dict[key] : STRINGS.en[key];
            for (var i = 1; i < arguments.length; i++) {
                s = s.split('{' + (i - 1) + '}').join(arguments[i]);
            }
            return s;
        }

        function isRtl() {
            var html = (document.documentElement.getAttribute('dir') || '').toLowerCase();
            var body = (document.body.getAttribute('dir') || '').toLowerCase();
            if (html === 'rtl' || body === 'rtl') { return true; }
            try {
                if (window.getComputedStyle(document.body).direction === 'rtl') { return true; }
            } catch (ex) { /* ignore */ }
            return isRtlLanguage(m.serverLang || document.documentElement.getAttribute('lang'));
        }

        // ---- building

        function build() {
            if (m.els && document.body.contains(m.els.panel) && document.body.contains(m.els.backdrop) &&
                document.body.contains(m.els.toggle) && document.body.contains(m.els.viewer)) { return; }

            // The client can replace document.body content; rebuild if our elements were removed.
            if (m.els) {
                [m.els.panel, m.els.backdrop, m.els.toggle, m.els.viewer].forEach(function (el) {
                    if (el.parentNode) { el.parentNode.removeChild(el); }
                });
            }

            var style = document.getElementById('atd-dz-style');
            if (!style) {
                style = document.createElement('style');
                style.id = 'atd-dz-style';
                document.head.appendChild(style);
            }
            style.textContent = CSS;

            var backdrop = document.createElement('div');
            backdrop.className = 'atd-bd';
            document.body.appendChild(backdrop);

            var panel = document.createElement('aside');
            panel.className = 'atd-pn';
            panel.setAttribute('role', 'complementary');
            panel.innerHTML =
                '<div class="atd-pn-head"><h2 class="atd-pn-title"></h2>' +
                '<button type="button" class="atd-pn-x">' + ICON_CLOSE + '</button></div>' +
                '<div class="atd-pn-body">' +
                '<div class="atd-pn-cap"></div><div class="atd-pn-rec"></div><div class="atd-pn-recname"></div>' +
                '<div class="atd-pn-sec"></div>' +
                '<div class="atd-pn-zone">' +
                '<div class="atd-pn-zicon">' + ICON_CLOUD + '</div>' +
                '<div class="atd-pn-ztitle"></div>' +
                '<div class="atd-pn-zor"></div>' +
                '<button type="button" class="atd-pn-browse"></button>' +
                '<input type="file" multiple style="display:none">' +
                '</div>' +
                '<div class="atd-pn-hint"></div>' +
                '<div class="atd-pn-msg" role="alert"></div>' +
                '<div class="atd-pn-sep"></div>' +
                '<div class="atd-pn-files-row"><div class="atd-pn-files-h"></div>' +
                '<button type="button" class="atd-pn-dlall"></button></div>' +
                '<ul class="atd-pn-list"></ul>' +
                '<div class="atd-pn-empty"></div>' +
                '<div class="atd-pn-menu" role="menu" hidden>' +
                '<button type="button" data-act="preview" role="menuitem"></button>' +
                '<button type="button" data-act="download" role="menuitem"></button>' +
                '<button type="button" data-act="delete" role="menuitem" class="atd-danger"></button>' +
                '</div>' +
                '</div>';
            document.body.appendChild(panel);

            var toggle = document.createElement('button');
            toggle.type = 'button';
            toggle.className = 'atd-tg';
            toggle.setAttribute('aria-expanded', 'false');
            toggle.innerHTML = '<span class="atd-tg-clip">' + ICON_CLIP + '</span><span class="atd-tg-dir"></span>';
            document.body.appendChild(toggle);

            var viewer = document.createElement('div');
            viewer.className = 'atd-vw';
            viewer.innerHTML =
                '<div class="atd-vw-bd"></div>' +
                '<div class="atd-vw-dlg" role="dialog" aria-modal="true" tabindex="-1">' +
                '<div class="atd-vw-head"><span class="atd-vw-ic"></span>' +
                '<div class="atd-vw-tt"><div class="atd-vw-name"></div><div class="atd-vw-meta"></div></div>' +
                '<button type="button" class="atd-vw-btn" data-vw="download">' + ICON_DOWNLOAD + '<span></span></button>' +
                '<button type="button" class="atd-vw-btn atd-icon" data-vw="delete">' + ICON_TRASH + '</button>' +
                '<span class="atd-vw-sep"></span>' +
                '<button type="button" class="atd-vw-btn atd-icon" data-vw="close">' + ICON_CLOSE + '</button>' +
                '</div>' +
                '<div class="atd-vw-body"><div class="atd-vw-stage"></div>' +
                '<button type="button" class="atd-vw-nav atd-vw-prev" data-vw="prev"></button>' +
                '<button type="button" class="atd-vw-nav atd-vw-next" data-vw="next"></button></div>' +
                '<div class="atd-vw-foot"><span class="atd-vw-dots"></span><span class="atd-vw-count"></span></div>' +
                '</div>';
            document.body.appendChild(viewer);

            m.els = {
                backdrop: backdrop,
                panel: panel,
                toggle: toggle,
                toggleDir: toggle.querySelector('.atd-tg-dir'),
                body: panel.querySelector('.atd-pn-body'),
                title: panel.querySelector('.atd-pn-title'),
                close: panel.querySelector('.atd-pn-x'),
                cap: panel.querySelector('.atd-pn-cap'),
                rec: panel.querySelector('.atd-pn-rec'),
                recName: panel.querySelector('.atd-pn-recname'),
                sec: panel.querySelector('.atd-pn-sec'),
                zTitle: panel.querySelector('.atd-pn-ztitle'),
                zOr: panel.querySelector('.atd-pn-zor'),
                browse: panel.querySelector('.atd-pn-browse'),
                input: panel.querySelector('input[type=file]'),
                hint: panel.querySelector('.atd-pn-hint'),
                msg: panel.querySelector('.atd-pn-msg'),
                filesHead: panel.querySelector('.atd-pn-files-h'),
                list: panel.querySelector('.atd-pn-list'),
                empty: panel.querySelector('.atd-pn-empty'),
                menu: panel.querySelector('.atd-pn-menu'),
                dlAll: panel.querySelector('.atd-pn-dlall'),
                viewer: viewer,
                vwDialog: viewer.querySelector('.atd-vw-dlg'),
                vwIcon: viewer.querySelector('.atd-vw-ic'),
                vwName: viewer.querySelector('.atd-vw-name'),
                vwMeta: viewer.querySelector('.atd-vw-meta'),
                vwDownload: viewer.querySelector('[data-vw=download]'),
                vwDelete: viewer.querySelector('[data-vw=delete]'),
                vwClose: viewer.querySelector('[data-vw=close]'),
                vwStage: viewer.querySelector('.atd-vw-stage'),
                vwPrev: viewer.querySelector('[data-vw=prev]'),
                vwNext: viewer.querySelector('[data-vw=next]'),
                vwDots: viewer.querySelector('.atd-vw-dots'),
                vwCount: viewer.querySelector('.atd-vw-count')
            };

            m.els.close.addEventListener('click', function () { closePanel(); });
            toggle.addEventListener('click', function () { togglePanel(); });
            m.els.browse.addEventListener('click', function () { m.els.input.click(); });
            m.els.input.addEventListener('change', function () {
                var files = Array.prototype.slice.call(m.els.input.files || []);
                m.els.input.value = '';
                if (files.length) { handleFiles(files, m.current, m.targetPromise); }
            });
            m.els.menu.addEventListener('click', function (e) {
                var btn = e.target.closest ? e.target.closest('button[data-act]') : null;
                var file = m.menuFile;
                hideMenu();
                if (!btn || !file) { return; }
                var act = btn.getAttribute('data-act');
                if (act === 'preview') { openPreview(file); }
                else if (act === 'download') { downloadFile(file); }
                else if (act === 'delete') { deleteFile(file); }
            });
            m.els.body.addEventListener('scroll', hideMenu);
            m.els.dlAll.addEventListener('click', function () { downloadAll(); });

            viewer.addEventListener('click', function (e) {
                var el = e.target.closest ? e.target.closest('[data-vw]') : null;
                if (e.target.classList.contains('atd-vw-bd')) { closePreview(); return; }
                if (!el) { return; }
                var act = el.getAttribute('data-vw');
                var f = m.viewer.list[m.viewer.index];
                if (act === 'close') { closePreview(); }
                else if (act === 'prev') { showPreviewAt(m.viewer.index - 1); }
                else if (act === 'next') { showPreviewAt(m.viewer.index + 1); }
                else if (act === 'dot') { showPreviewAt(parseInt(el.getAttribute('data-i'), 10)); }
                else if (act === 'download' && f) { downloadFile(f, m.viewer.inst); }
                else if (act === 'delete' && f) { deleteFromPreview(f); }
            });

            // Keep clicks inside the panel and on the tab away from the form underneath.
            ['mousedown', 'click', 'dblclick', 'keydown', 'contextmenu'].forEach(function (type) {
                panel.addEventListener(type, function (e) { e.stopPropagation(); }, false);
                toggle.addEventListener(type, function (e) { e.stopPropagation(); }, false);
                viewer.addEventListener(type, function (e) { e.stopPropagation(); }, false);
            });

            applyTexts();
        }

        function applyTexts() {
            var e = m.els;
            if (!e) { return; }
            e.panel.setAttribute('aria-label', T('title'));
            e.title.textContent = T('title');
            e.close.title = T('close');
            e.close.setAttribute('aria-label', T('close'));
            e.zTitle.textContent = e.panel.classList.contains('atd-blocked') ? T('cantAttach') :
                (e.panel.classList.contains('atd-over') ? T('dropNow') : T('drop'));
            e.zOr.textContent = T('or');
            e.browse.textContent = T('browse');
            e.menu.querySelector('[data-act=preview]').textContent = T('preview');
            e.menu.querySelector('[data-act=download]').textContent = T('download');
            e.menu.querySelector('[data-act=delete]').textContent = T('del');
            e.vwDownload.querySelector('span').textContent = T('download');
            e.vwDelete.title = T('del');
            e.vwDelete.setAttribute('aria-label', T('del'));
            e.vwClose.title = T('close');
            e.vwClose.setAttribute('aria-label', T('close'));
            e.vwPrev.title = T('prev');
            e.vwPrev.setAttribute('aria-label', T('prev'));
            e.vwNext.title = T('next');
            e.vwNext.setAttribute('aria-label', T('next'));
            updateDownloadAll();
            updateToggle();
        }

        function applyDirection() {
            var rtl = isRtl();
            var p = m.els.panel;
            p.classList.toggle('atd-rtl', rtl);
            p.setAttribute('dir', rtl ? 'rtl' : 'ltr');
            p.style.top = topOffset() + 'px';
            updateToggle();
        }

        // ---- edge tab (show / hide)

        function updateToggle() {
            if (!m.els) { return; }
            var t = m.els.toggle;
            var rtl = m.els.panel.classList.contains('atd-rtl');
            var show = m.panelOpen || !!pickActive();
            var offset = m.panelOpen ? (m.els.panel.offsetWidth || 380) + 'px' : '0px';

            t.classList.toggle('atd-show', show);
            t.classList.toggle('atd-rtl', rtl);
            t.setAttribute('dir', rtl ? 'rtl' : 'ltr');
            t.style.right = rtl ? 'auto' : offset;
            t.style.left = rtl ? offset : 'auto';
            t.setAttribute('aria-expanded', m.panelOpen ? 'true' : 'false');
            t.title = m.panelOpen ? T('hide') : T('show');
            t.setAttribute('aria-label', t.title);
            // The arrow points the way the panel will move: out from the edge to open, back to the edge to close.
            var pointLeft = rtl ? m.panelOpen : !m.panelOpen;
            m.els.toggleDir.innerHTML = pointLeft ? CHEVRON_LEFT : CHEVRON_RIGHT;
        }

        function togglePanel() {
            if (m.panelOpen) {
                closePanel();
                return;
            }
            var inst = pickActive();
            if (!inst) { updateToggle(); return; }
            openPanel(inst);
            m.pinned = true;      // opened by the user: stays open until the tab, X or Esc closes it
        }

        // Shows the tab only on pages that support attachments, and makes an open panel
        // follow the user when another page/form becomes the active one.
        function watch() {
            if (!pickActive() && !m.panelOpen) {
                if (m.els) { updateToggle(); }
                return;
            }
            build();
            if (m.panelOpen && !m.dragging) {
                var inst = pickActive();
                if (!inst) {
                    closePanel();
                } else if (inst !== m.current) {
                    m.current = inst;
                    refresh(inst);
                }
            }
            if (!m.panelOpen) { m.els.panel.classList.toggle('atd-rtl', isRtl()); }
            updateToggle();
        }

        // ---- active form

        function pickActive() {
            m.instances = m.instances.filter(function (inst) {
                return document.body.contains(inst.hostElement);
            });
            // The newest visible form wins (forms behind the current one are hidden in the client).
            for (var i = m.instances.length - 1; i >= 0; i--) {
                if (isVisible(m.instances[i].hostElement)) { return m.instances[i]; }
            }
            return null;
        }

        // ---- panel

        function openPanel(inst) {
            build();
            m.current = inst;
            applyDirection();
            if (!m.panelOpen) {
                m.panelOpen = true;
                m.files = [];
                showLoading();
                // Next frame, so the slide-in animation runs from the side.
                requestAnimationFrame(function () {
                    if (m.panelOpen) { m.els.panel.classList.add('atd-open'); }
                });
            }
            updateToggle();
            return refresh(inst);
        }

        function closePanel() {
            clearTimeout(m.refreshTimer);
            hideMenu();
            closePreview();
            clearPreviewCache();
            m.panelOpen = false;
            m.pinned = false;
            m.current = null;
            m.target = null;
            setMessage('');
            if (m.els) { m.els.panel.classList.remove('atd-open', 'atd-over', 'atd-dragging'); }
            updateToggle();
            // Finished rows are dropped; rows still uploading come back if the panel is opened again.
            m.pending = m.pending.filter(function (p) { return p.state === 'wait' || p.state === 'up'; });
        }

        function showLoading() {
            var e = m.els;
            e.panel.classList.add('atd-loading');
            e.panel.classList.remove('atd-blocked');
            e.cap.textContent = T('loading');
            e.rec.textContent = '';
            e.recName.textContent = '';
            e.sec.textContent = '';
            e.hint.textContent = '';
            applyTexts();
            renderFiles();
        }

        function refresh(inst) {
            inst = inst || m.current;
            if (!inst) { return Promise.resolve(null); }
            var promise = inst.callServer('GetTarget', {})
                .catch(function (err) { return { ok: false, message: err && err.message }; })
                .then(function (info) {
                    if (m.panelOpen && m.current === inst && m.targetPromise === promise) { applyTarget(info); }
                    return info;
                });
            m.targetPromise = promise;
            return promise;
        }

        function scheduleRefresh(ms) {
            clearTimeout(m.refreshTimer);
            m.refreshTimer = setTimeout(function () {
                if (!m.panelOpen || m.dragging) { return; }
                var inst = pickActive();
                if (!inst) { closePanel(); return; }
                m.current = inst;
                refresh(inst);
            }, ms);
        }

        function applyTarget(info) {
            var e = m.els;
            info = info || { ok: false };
            m.target = info;

            if (info.lang) {
                m.serverLang = info.lang;
                m.lang = langKey(info.lang);
                applyDirection();
            }

            e.panel.classList.remove('atd-loading');

            var label = info.table || '';
            var noun = m.lang === 'en' ? (singular(label) || T('record')) : (label || T('record'));
            var nounInText = m.lang === 'en' ? lowerFirst(noun) : noun;

            if (info.ok) {
                e.panel.classList.remove('atd-blocked');
                e.cap.textContent = T('selected', nounInText);
                e.rec.textContent = info.recordId || '';
                e.recName.textContent = info.recordName && info.recordName !== info.recordId ? info.recordName : '';
                e.sec.textContent = T('section', noun);
                e.hint.textContent = T('hint', nounInText);
                m.canDelete = !!info.canDelete;
                m.files = info.files || [];
                // Another record: previews in memory belong to the old one.
                var recordKey = (info.table || '') + '|' + (info.recordId || '');
                if (recordKey !== m.cacheRecord) { clearPreviewCache(); m.cacheRecord = recordKey; m.selectedId = null; }
                // Uploaded files are now in the server list.
                m.pending = m.pending.filter(function (p) { return p.state !== 'ok'; });
            } else {
                e.panel.classList.add('atd-blocked');
                e.cap.textContent = '';
                e.rec.textContent = '';
                e.recName.textContent = '';
                e.sec.textContent = '';
                e.hint.textContent = info.message || T('noTarget');
                m.canDelete = false;
                m.files = [];
            }
            applyTexts();
            renderFiles();
        }

        function setMessage(text) {
            clearTimeout(m.msgTimer);
            if (!m.els) { return; }
            m.els.msg.textContent = text || '';
            if (text) { m.msgTimer = setTimeout(function () { m.els.msg.textContent = ''; }, MESSAGE_MS); }
        }

        // ---- file list

        function renderFiles() {
            var e = m.els;
            hideMenu();
            e.list.innerHTML = '';
            m.pending.forEach(function (p) { e.list.appendChild(p.li); });
            m.files.forEach(function (f) { e.list.appendChild(fileRow(f)); });

            var blocked = e.panel.classList.contains('atd-blocked');
            var loading = e.panel.classList.contains('atd-loading');
            e.filesHead.textContent = T('files', m.files.length);
            e.filesHead.style.display = blocked && !m.pending.length ? 'none' : '';
            e.empty.textContent = !loading && !blocked && !m.files.length && !m.pending.length ? T('noFiles') : '';
            updateDownloadAll();
        }

        function downloadableCount() {
            return m.files.filter(function (f) { return f.kind !== 'note'; }).length;
        }

        function updateDownloadAll() {
            var e = m.els;
            if (!e) { return; }
            var count = downloadableCount();
            var blocked = e.panel.classList.contains('atd-blocked') || e.panel.classList.contains('atd-loading');
            e.dlAll.style.display = !blocked && (count || m.dlAllBusy) ? '' : 'none';
            e.dlAll.disabled = m.dlAllBusy;
            e.dlAll.innerHTML = m.dlAllBusy ? '<span class="atd-spin"></span><span></span>' : ICON_DOWNLOAD + '<span></span>';
            e.dlAll.querySelector('span:last-child').textContent = m.dlAllBusy ? T('preparing', m.dlAllCount || count) : T('downloadAll');
        }

        function fileRow(f) {
            var li = document.createElement('li');
            var isFile = f.kind !== 'note';
            var tip = [f.name, f.created, f.by].filter(function (x) { return !!x; }).join('\n');

            var icon = document.createElement('span');
            icon.className = 'atd-pn-ic';
            icon.innerHTML = fileIcon(f.ext || extOf(f.name), f.kind);

            var text = document.createElement('div');
            text.className = 'atd-pn-fn';
            var name = document.createElement('span');
            name.className = 'atd-pn-name';
            name.textContent = f.name || '';
            name.title = isFile ? tip + '\n' + T('previewHint') : tip;
            text.appendChild(name);

            if (isFile) {
                li.className = 'atd-file' + (String(f.id) === m.selectedId ? ' atd-sel' : '');
                li.tabIndex = 0;
                li.addEventListener('click', function (ev) {
                    if (ev.target.closest && ev.target.closest('.atd-pn-more')) { return; }
                    selectFile(f, li);
                });
                li.addEventListener('dblclick', function (ev) {
                    if (ev.target.closest && ev.target.closest('.atd-pn-more')) { return; }
                    ev.preventDefault();
                    openPreview(f);
                });
                li.addEventListener('keydown', function (ev) {
                    if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); openPreview(f); }
                });
            }

            li.appendChild(icon);
            li.appendChild(text);

            if (isFile || m.canDelete) {
                var more = document.createElement('button');
                more.type = 'button';
                more.className = 'atd-pn-more';
                more.title = T('more');
                more.setAttribute('aria-label', T('more'));
                more.setAttribute('aria-haspopup', 'menu');
                more.innerHTML = ICON_MORE;
                more.addEventListener('click', function (ev) {
                    ev.stopPropagation();
                    if (m.menuFile === f && !m.els.menu.hidden) { hideMenu(); } else { showMenu(f, more); }
                });
                li.appendChild(more);
            }
            return li;
        }

        function selectFile(f, li) {
            m.selectedId = String(f.id);
            Array.prototype.forEach.call(m.els.list.querySelectorAll('li.atd-sel'), function (x) {
                x.classList.remove('atd-sel');
            });
            if (li) { li.classList.add('atd-sel'); }
        }

        function makePending(file) {
            var li = document.createElement('li');
            li.innerHTML =
                '<span class="atd-pn-ic">' + fileIcon(extOf(file.name), 'file') + '</span>' +
                '<div class="atd-pn-fn"><span class="atd-pn-name"></span><span class="atd-pn-meta"></span>' +
                '<div class="atd-pn-bar"><i></i></div></div>';
            var name = li.querySelector('.atd-pn-name');
            var meta = li.querySelector('.atd-pn-meta');
            var fill = li.querySelector('.atd-pn-bar i');
            name.textContent = file.name;
            name.title = file.name;
            meta.textContent = T('waiting', formatSize(file.size));

            var p = {
                li: li,
                state: 'wait',
                progress: function (fraction) {
                    var pct = Math.round(fraction * 100);
                    p.state = 'up';
                    fill.style.width = pct + '%';
                    meta.textContent = T('uploading', pct);
                },
                done: function () {
                    p.state = 'ok';
                    li.className = 'atd-ok';
                    fill.style.width = '100%';
                    meta.textContent = '✓ ' + T('attached');
                },
                fail: function (message) {
                    p.state = 'fail';
                    li.className = 'atd-fail';
                    fill.style.width = '100%';
                    meta.textContent = '✗ ' + (message || T('failed'));
                    // A failed row can be removed from the list.
                    var x = document.createElement('button');
                    x.type = 'button';
                    x.className = 'atd-pn-more';
                    x.title = T('dismiss');
                    x.setAttribute('aria-label', T('dismiss'));
                    x.innerHTML = ICON_CLOSE.replace('<svg ', '<svg style="fill:none;stroke:currentColor;stroke-width:1.4" ');
                    x.addEventListener('click', function () {
                        m.pending = m.pending.filter(function (q) { return q !== p; });
                        if (li.parentNode) { li.parentNode.removeChild(li); }
                        if (m.panelOpen) { renderFiles(); }
                    });
                    li.appendChild(x);
                }
            };
            return p;
        }

        // ---- "..." menu

        function showMenu(f, anchor) {
            var e = m.els;
            var isFile = f.kind !== 'note';
            m.menuFile = f;
            e.menu.querySelector('[data-act=preview]').style.display = isFile ? '' : 'none';
            e.menu.querySelector('[data-act=download]').style.display = isFile ? '' : 'none';
            e.menu.querySelector('[data-act=delete]').style.display = m.canDelete ? '' : 'none';
            e.menu.hidden = false;

            var body = e.body.getBoundingClientRect();
            var a = anchor.getBoundingClientRect();
            var top = a.bottom - body.top + e.body.scrollTop + 2;
            var menuHeight = e.menu.offsetHeight;
            if (a.bottom + menuHeight + 8 > window.innerHeight) {
                top = a.top - body.top + e.body.scrollTop - menuHeight - 2;
            }
            e.menu.style.top = top + 'px';
            if (e.panel.classList.contains('atd-rtl')) {
                e.menu.style.left = (a.left - body.left) + 'px';
                e.menu.style.right = 'auto';
            } else {
                e.menu.style.right = (body.right - a.right) + 'px';
                e.menu.style.left = 'auto';
            }
        }

        function hideMenu() {
            m.menuFile = null;
            if (m.els) { m.els.menu.hidden = true; }
        }

        // ---- open / download / delete

        // ---- preview viewer

        function openPreview(f) {
            var inst = m.current;
            if (!inst || !f || f.kind === 'note') { return; }
            build();
            hideMenu();
            var v = m.viewer;
            v.inst = inst;
            v.list = m.files.filter(function (x) { return x.kind !== 'note'; });
            v.index = 0;
            for (var i = 0; i < v.list.length; i++) {
                if (String(v.list[i].id) === String(f.id)) { v.index = i; break; }
            }
            if (!v.list.length) { return; }
            v.open = true;
            m.selectedId = String(f.id);
            var rtl = m.els.panel.classList.contains('atd-rtl');
            m.els.viewer.classList.toggle('atd-rtl', rtl);
            m.els.viewer.setAttribute('dir', rtl ? 'rtl' : 'ltr');
            m.els.vwPrev.innerHTML = rtl ? CHEVRON_RIGHT : CHEVRON_LEFT;
            m.els.vwNext.innerHTML = rtl ? CHEVRON_LEFT : CHEVRON_RIGHT;
            m.els.viewer.classList.add('atd-open');
            showPreviewAt(v.index);
            try { m.els.vwDialog.focus(); } catch (ex) { /* ignore */ }
        }

        function closePreview() {
            var v = m.viewer;
            if (!v.open) { return; }
            v.open = false;
            v.token++;
            clearStage();
            if (m.els) { m.els.viewer.classList.remove('atd-open'); }
            if (m.panelOpen) { renderFiles(); }   // shows the selected file
        }

        function clearStage() {
            var v = m.viewer;
            if (v.url) { URL.revokeObjectURL(v.url); v.url = null; }
            if (m.els) {
                m.els.vwStage.innerHTML = '';
                m.els.vwStage.className = 'atd-vw-stage';
            }
        }

        function showPreviewAt(index) {
            var v = m.viewer;
            var e = m.els;
            var n = v.list.length;
            if (!v.open || !n) { closePreview(); return; }
            if (index < 0 || index >= n) { return; }
            v.index = index;
            var f = v.list[index];
            var ext = f.ext || extOf(f.name);
            var token = ++v.token;
            m.selectedId = String(f.id);

            e.vwIcon.innerHTML = fileIcon(ext, 'file');
            e.vwName.textContent = f.name || '';
            e.vwName.title = f.name || '';
            var record = m.target && m.target.recordId ? m.target.recordId : '';
            var added = f.created ? (f.by ? T('added', f.created, f.by) : f.created) : '';
            e.vwMeta.textContent = [record, added].filter(function (x) { return !!x; }).join(' · ');
            e.vwDelete.style.display = m.canDelete ? '' : 'none';

            e.viewer.classList.toggle('atd-single', n < 2);
            e.vwPrev.disabled = index === 0;
            e.vwNext.disabled = index === n - 1;
            e.vwDots.innerHTML = '';
            if (n > 1 && n <= 12) {
                for (var i = 0; i < n; i++) {
                    var dot = document.createElement('i');
                    dot.setAttribute('data-vw', 'dot');
                    dot.setAttribute('data-i', String(i));
                    dot.title = v.list[i].name;
                    if (i === index) { dot.className = 'atd-on'; }
                    e.vwDots.appendChild(dot);
                }
            }
            e.vwCount.textContent = T('counter', index + 1, n) + (n > 1 ? ' · ' + T('navHint') : '');

            clearStage();
            var kind = previewKind(ext);
            if (kind === 'none') { renderCard(f, T('noPreview')); return; }

            e.vwStage.innerHTML = '<div class="atd-vw-loading"><span class="atd-spin"></span><span></span></div>';
            e.vwStage.querySelector('.atd-vw-loading span:last-child').textContent = T('loadingPreview');

            getPreview(v.inst, f)
                .then(function (p) {
                    if (token !== v.token || !v.open) { return; }
                    if (p.tooLarge) { renderCard(f, T('tooLarge', formatSize(p.size))); return; }
                    renderContent(f, kind, ext, p.blob, token);
                })
                .catch(function (err) {
                    if (token !== v.token || !v.open) { return; }
                    renderCard(f, err && err.message ? err.message : T('previewFailed'));
                });
        }

        function renderContent(f, kind, ext, blob, token) {
            var v = m.viewer;
            var stage = m.els.vwStage;
            clearStage();

            if (kind === 'text') {
                blob.slice(0, TEXT_PREVIEW_MAX * 4).text().then(function (text) {
                    if (token !== v.token || !v.open) { return; }
                    var pre = document.createElement('pre');
                    pre.setAttribute('dir', 'auto');
                    pre.textContent = text.length > TEXT_PREVIEW_MAX ? text.substring(0, TEXT_PREVIEW_MAX) + '\n…' : text;
                    stage.innerHTML = '';
                    stage.appendChild(pre);
                }).catch(function () { renderCard(f, T('previewFailed')); });
                return;
            }

            v.url = URL.createObjectURL(blob);

            if (kind === 'pdf') {
                var frame = document.createElement('iframe');
                frame.title = f.name || '';
                frame.src = v.url;
                stage.classList.add('atd-pdf');
                stage.appendChild(frame);
                return;
            }

            var img = new Image();
            img.alt = f.name || '';
            img.onerror = function () { if (token === v.token) { renderCard(f, T('noPreview')); } };
            img.onclick = function () { stage.classList.toggle('atd-zoom'); };
            img.src = v.url;
            stage.appendChild(img);
        }

        function renderCard(f, message) {
            var stage = m.els.vwStage;
            clearStage();
            stage.innerHTML =
                '<div class="atd-vw-card"><div class="atd-vw-cardic">' + fileIcon(f.ext || extOf(f.name), 'file') + '</div>' +
                '<div class="atd-vw-cardname"></div><div class="atd-vw-cardmsg"></div>' +
                '<button type="button" class="atd-vw-btn atd-primary" data-vw="download">' + ICON_DOWNLOAD + '<span></span></button></div>';
            stage.querySelector('.atd-vw-cardname').textContent = f.name || '';
            stage.querySelector('.atd-vw-cardmsg').textContent = message || '';
            stage.querySelector('.atd-vw-btn span').textContent = T('download');
        }

        function clearPreviewCache() {
            m.cache = {};
            m.cacheOrder = [];
        }

        // One preview transfer at a time: the server keeps a single preview stream per form.
        function getPreview(inst, f) {
            var key = String(f.id);
            if (m.cache[key]) { return m.cache[key]; }
            var promise = m.previewChain.then(function () { return fetchPreview(inst, f); });
            m.previewChain = promise.catch(function () { /* keep the chain going */ });
            m.cache[key] = promise;
            m.cacheOrder.push(key);
            promise.catch(function () {
                if (m.cache[key] === promise) { delete m.cache[key]; }
            });
            while (m.cacheOrder.length > PREVIEW_CACHE) { delete m.cache[m.cacheOrder.shift()]; }
            return promise;
        }

        function fetchPreview(inst, f) {
            var ext = f.ext || extOf(f.name);
            function end() { inst.callServer('EndPreview', {}).catch(function () { /* ignore */ }); }

            return inst.callServer('BeginPreview', { _docuRefId: String(f.id) })
                .then(function (res) {
                    if (!res.ok) { throw new Error(res.message || T('previewFailed')); }
                    if (res.tooLarge) { return { tooLarge: true, size: res.size }; }

                    var size = res.size || 0;
                    var parts = [];
                    function next(offset) {
                        if (offset >= size) { return Promise.resolve(); }
                        return inst.callServer('PreviewChunk', { _offset: offset }).then(function (r) {
                            if (!r.ok) { throw new Error(r.message || T('previewFailed')); }
                            var bytes = base64ToBytes(r.data);
                            if (!bytes.length) { throw new Error(T('previewFailed')); }
                            parts.push(bytes);
                            return next(offset + bytes.length);
                        });
                    }
                    return next(0).then(function () {
                        return { blob: new Blob(parts, { type: previewMime(ext, res.mime) }), size: size };
                    });
                })
                .then(function (result) { end(); return result; }, function (err) { end(); throw err; });
        }

        function deleteFromPreview(f) {
            var v = m.viewer;
            var inst = v.inst;
            if (!inst || !window.confirm(T('confirmDel', f.name))) { return; }
            inst.callServer('DeleteFile', { _docuRefId: String(f.id) })
                .then(function (res) {
                    if (!res.ok) { throw new Error(res.message); }
                    delete m.cache[String(f.id)];
                    m.files = m.files.filter(function (x) { return String(x.id) !== String(f.id); });
                    v.list = v.list.filter(function (x) { return String(x.id) !== String(f.id); });
                    renderFiles();
                    refresh(inst);
                    if (!v.list.length) { closePreview(); } else { showPreviewAt(Math.min(v.index, v.list.length - 1)); }
                })
                .catch(function (err) {
                    closePreview();
                    setMessage(err && err.message);
                });
        }

        function downloadAll() {
            var inst = m.current;
            var count = downloadableCount();
            if (!inst || m.dlAllBusy || !count) { return; }
            m.dlAllBusy = true;
            m.dlAllCount = count;
            updateDownloadAll();
            inst.callServer('DownloadAll', {})
                .then(function (res) { if (!res.ok) { throw new Error(res.message); } })
                .catch(function (err) { setMessage(err && err.message ? err.message : T('openFailed')); })
                .then(function () {
                    m.dlAllBusy = false;
                    updateDownloadAll();
                });
        }

        function downloadFile(f, fromInst) {
            var inst = fromInst || m.current;
            if (!inst) { return; }
            inst.callServer('DownloadFile', { _docuRefId: String(f.id) })
                .then(function (res) { if (!res.ok) { throw new Error(res.message); } })
                .catch(function (err) { setMessage(err && err.message ? err.message : T('openFailed')); });
        }

        function deleteFile(f) {
            var inst = m.current;
            if (!inst) { return; }
            if (!window.confirm(T('confirmDel', f.name))) { return; }
            inst.callServer('DeleteFile', { _docuRefId: String(f.id) })
                .then(function (res) {
                    if (!res.ok) { throw new Error(res.message); }
                    m.files = m.files.filter(function (x) { return x !== f; });
                    renderFiles();
                    refresh(inst);
                })
                .catch(function (err) { setMessage(err && err.message); });
        }

        // ---- uploading

        function uploadOne(inst, file, info, row) {
            var chunkBytes = info.chunkBytes || 524288;

            if (info.maxBytes && file.size > info.maxBytes) {
                row.fail('> ' + formatSize(info.maxBytes));
                return Promise.resolve(false);
            }

            function sendFrom(offset) {
                if (offset >= file.size) { return Promise.resolve(); }
                var end = Math.min(offset + chunkBytes, file.size);
                return blobToBase64(file.slice(offset, end))
                    .then(function (b64) { return inst.callServer('AppendChunk', { _chunk: b64 }); })
                    .then(function (res) {
                        if (!res.ok) { throw new Error(res.message); }
                        row.progress(end / file.size);
                        return sendFrom(end);
                    });
            }

            return inst.callServer('BeginUpload', { _fileName: file.name, _fileSize: file.size })
                .then(function (res) {
                    if (!res.ok) { throw new Error(res.message); }
                    row.progress(0);
                    return sendFrom(0);
                })
                .then(function () { return inst.callServer('EndUpload', {}); })
                .then(function (res) {
                    if (!res.ok) { throw new Error(res.message); }
                    row.done();
                    return true;
                })
                .catch(function (err) {
                    row.fail(err && err.message);
                    // Fire and forget: never wait on the cancel call, so a slow server can't lock the queue.
                    inst.callServer('CancelUpload', {}).catch(function () { /* ignore */ });
                    return false;
                });
        }

        // One job = the files of one drop. Jobs run one after another; dropping again just adds a job.
        function runJob(job) {
            return job.targetPromise
                .catch(function (err) { return { ok: false, message: err && err.message }; })
                .then(function (info) {
                    if (!info || !info.ok) {
                        job.rows.forEach(function (row) {
                            row.fail(info && info.message ? info.message : T('failed'));
                        });
                        return;
                    }
                    return job.files.reduce(function (chain, file, i) {
                        return chain.then(function () { return uploadOne(job.inst, file, info, job.rows[i]); });
                    }, Promise.resolve());
                })
                .then(function () {
                    // Show the new files in the list.
                    if (m.panelOpen && m.current === job.inst) { return refresh(job.inst); }
                    if (m.panelOpen) { renderFiles(); }
                });
        }

        function runQueue() {
            if (m.running) { return; }
            var job = m.queue.shift();
            if (!job) { return; }
            m.running = true;
            runJob(job)
                .catch(function () { /* a job must never stop the queue */ })
                .then(function () {
                    m.running = false;
                    runQueue();
                });
        }

        function handleFiles(files, inst, targetPromise) {
            if (!inst || !files.length) { return; }
            if (!m.panelOpen || m.current !== inst) { targetPromise = openPanel(inst); }
            if (!targetPromise) { targetPromise = refresh(inst); }
            m.pinned = true;
            setMessage('');

            var rows = files.map(makePending);
            // Newest uploads on top.
            m.pending = rows.concat(m.pending);
            renderFiles();

            m.queue.push({ inst: inst, files: files, rows: rows, targetPromise: targetPromise });
            runQueue();
        }

        // ---- dragging

        function startDrag() {
            var inst = pickActive();
            if (!inst) { return false; }
            m.dragging = true;
            clearTimeout(m.refreshTimer);
            hideMenu();
            closePreview();
            if (!m.panelOpen || m.current !== inst) {
                openPanel(inst);
            } else {
                applyDirection();
                refresh(inst);    // the selected record may have changed since the panel was opened
            }
            m.els.backdrop.classList.add('atd-open');
            m.els.panel.classList.add('atd-dragging');
            return true;
        }

        function setOver(over) {
            if (!m.els) { return; }
            var was = m.els.panel.classList.contains('atd-over');
            if (was === over) { return; }
            m.els.panel.classList.toggle('atd-over', over);
            applyTexts();
        }

        function endDrag(dropped) {
            clearTimeout(m.hideTimer);
            m.hideTimer = null;
            if (!m.dragging) { return; }
            m.dragging = false;
            if (m.els) {
                m.els.backdrop.classList.remove('atd-open');
                m.els.panel.classList.remove('atd-dragging');
                setOver(false);
            }
            if (!dropped && !m.pinned) { closePanel(); }
        }

        function scheduleEnd(ms) {
            clearTimeout(m.hideTimer);
            m.hideTimer = setTimeout(function () { endDrag(false); }, ms);
        }

        function inPanel(target) {
            return !!m.els && !!target && m.els.panel.contains(target);
        }

        function inOurUi(target) {
            return inPanel(target) || (!!m.els && !!target && (m.els.viewer.contains(target) || m.els.toggle.contains(target)));
        }

        window.addEventListener('dragenter', function (e) {
            if (!hasFiles(e)) { return; }
            m.lastDragAt = Date.now();
            if (!m.dragging) { startDrag(); }
            if (m.dragging) { scheduleEnd(HIDE_AFTER_DRAG_MS); }
        }, true);

        window.addEventListener('dragover', function (e) {
            if (!hasFiles(e) || !m.dragging) { return; }
            m.lastDragAt = Date.now();
            // dragover keeps firing while the mouse is inside the window; when it stops, the drag is over.
            scheduleEnd(HIDE_AFTER_DRAG_MS);
            var over = inPanel(e.target);
            var blocked = !!m.target && !m.target.ok;
            setOver(over && !blocked);
            if (over) {
                e.preventDefault();
                e.dataTransfer.dropEffect = blocked ? 'none' : 'copy';
            }
        }, true);

        window.addEventListener('dragleave', function (e) {
            if (!m.dragging) { return; }
            // No element to move to = the pointer left the browser window.
            if (!e.relatedTarget) { scheduleEnd(HIDE_AFTER_LEAVE_MS); }
        }, true);

        window.addEventListener('drop', function (e) {
            if (!m.dragging) { return; }
            if (hasFiles(e) && inPanel(e.target)) {
                e.preventDefault();
                e.stopPropagation();
                var files = Array.prototype.slice.call(e.dataTransfer.files || []);  // must be copied during the drop
                var inst = m.current;
                var targetPromise = m.targetPromise;
                endDrag(true);
                setTimeout(function () { handleFiles(files, inst, targetPromise); }, 0);
            } else {
                endDrag(false);
            }
        }, true);

        window.addEventListener('dragend', function () { endDrag(false); }, true);

        // Mouse events don't fire during a drag, so any of these means the drag is over.
        ['mousemove', 'mousedown', 'pointerdown', 'wheel'].forEach(function (type) {
            window.addEventListener(type, function () {
                if (m.dragging && Date.now() - m.lastDragAt > 150) { endDrag(false); }
            }, true);
        });

        // Close the "..." menu when clicking elsewhere.
        window.addEventListener('mousedown', function (e) {
            if (m.els && !m.els.menu.hidden && !m.els.menu.contains(e.target) &&
                !(e.target.closest && e.target.closest('.atd-pn-more'))) {
                hideMenu();
            }
        }, true);

        // While the panel is open, follow the record the user selects in the page.
        window.addEventListener('pointerup', function (e) {
            if (m.panelOpen && !m.dragging && !m.viewer.open && !inOurUi(e.target)) { scheduleRefresh(REFRESH_AFTER_CLICK_MS); }
        }, true);
        window.addEventListener('keyup', function (e) {
            if (!m.panelOpen || m.dragging || m.viewer.open || inOurUi(e.target)) { return; }
            if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', 'Enter', 'Tab'].indexOf(e.key) >= 0) {
                scheduleRefresh(REFRESH_AFTER_CLICK_MS);
            }
        }, true);
        window.addEventListener('resize', function () { if (m.panelOpen) { applyDirection(); } });

        window.addEventListener('blur', function () { if (m.dragging) { scheduleEnd(HIDE_AFTER_DRAG_MS); } });
        document.addEventListener('visibilitychange', function () { if (document.hidden) { endDrag(false); } });

        // Files dropped where nobody handles them must not open in the browser.
        document.addEventListener('dragover', function (e) {
            if (hasFiles(e) && !e.defaultPrevented) {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'none';
            }
        }, false);

        document.addEventListener('drop', function (e) {
            if (hasFiles(e) && !e.defaultPrevented) { e.preventDefault(); }
        }, false);

        document.addEventListener('keydown', function (e) {
            if (m.viewer.open && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
                var rtl = m.els.viewer.classList.contains('atd-rtl');
                var forward = (e.key === 'ArrowRight') !== rtl;
                e.preventDefault();
                e.stopPropagation();
                showPreviewAt(m.viewer.index + (forward ? 1 : -1));
                return;
            }
            if (e.key !== 'Escape' && e.key !== 'Esc') { return; }
            if (m.viewer.open) { e.stopPropagation(); closePreview(); }
            else if (m.els && !m.els.menu.hidden) { hideMenu(); }
            else if (m.dragging) { endDrag(false); }
            else if (m.panelOpen) { closePanel(); }
        }, true);

        m.register = function (inst) {
            if (m.instances.indexOf(inst) < 0) { m.instances.push(inst); }
            setTimeout(watch, 0);
        };

        setInterval(watch, WATCH_MS);

        return m;
    }

    // New global name, so a manager left by an older cached copy of this script is never reused.
    var manager = window.AttachDropManagerV1 || (window.AttachDropManagerV1 = createManager());

    // ------------------------------------------------------------------ extensible control

    $dyn.ui.defaults.AttachmentDrop = {};

    $dyn.controls.AttachmentDrop = function (data, element) {
        var self = this;
        $dyn.ui.Control.apply(self, arguments);
        $dyn.ui.applyDefaults(self, data, $dyn.ui.defaults.AttachmentDrop);
    };

    $dyn.controls.AttachmentDrop.prototype = $dyn.ui.extendPrototype($dyn.ui.Control.prototype, {
        init: function (data, element) {
            var self = this;
            $dyn.ui.Control.prototype.init.apply(self, arguments);
            self.hostElement = element && element.jquery ? element[0] : element;
            manager.register(self);
        },

        // Calls a [FormCommandAttribute] method on AttachmentDropControl and returns a Promise of its JSON answer.
        // The Promise always settles: with the answer, or with an error after CALL_TIMEOUT_MS.
        callServer: function (command, params) {
            var self = this;
            return new Promise(function (resolve, reject) {
                var finished = false;
                var timer = setTimeout(function () {
                    if (!finished) { finished = true; reject(new Error('The server did not answer in time.')); }
                }, CALL_TIMEOUT_MS);
                try {
                    if (!self[command]) {
                        throw new Error('Command ' + command + ' is not available on this page.');
                    }
                    $dyn.callFunction(self[command], self, params || {}, function (result) {
                        if (finished) { return; }
                        finished = true;
                        clearTimeout(timer);
                        resolve(parseResult(result));
                    });
                } catch (ex) {
                    if (!finished) {
                        finished = true;
                        clearTimeout(timer);
                        reject(ex);
                    }
                }
            });
        }
    });
})();
 