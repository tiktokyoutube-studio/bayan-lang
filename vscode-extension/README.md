# إضافة بيان لـ VS Code

بتلوّن ملفات لغة **بيان** (امتداد `.by`) وبتدّيك اختصارات للكتابة (اكتب `كرر` أو `دالة` واضغط Tab).

## التثبيت (أسهل طريقة)
1. نزّل ملف `bayan-lang-2.0.0.vsix` من الريبو.
2. افتح VS Code وروح على Extensions (Ctrl+Shift+X).
3. اضغط على النقط التلاتة `...` فوق، واختار **Install from VSIX...**، واختار الملف.
4. افتح أي ملف ينتهي بـ `.by`: هتلاقي الكود ملوّن واسم اللغة «Bayan» تحت على اليمين.

أو من التيرمنال:
```
code --install-extension bayan-lang-2.0.0.vsix
```

## التثبيت من الفولدر (من غير vsix)
انسخ فولدر `vscode-extension` كله إلى:
- ويندوز: `%USERPROFILE%\.vscode\extensions\bayan-lang-2.0.0`
- ماك / لينكس: `~/.vscode/extensions/bayan-lang-2.0.0`

وبعدها اقفل VS Code وافتحه تاني.

## تشغيل البرنامج
بعد تثبيت Node.js، من التيرمنال جوه VS Code:
```
node run.js برنامجي.by
```
