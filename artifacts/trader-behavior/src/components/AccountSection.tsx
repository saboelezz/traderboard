import { useState } from "react";
import { Link } from "wouter";
import { useClerk } from "@clerk/react";
import { Trash2 } from "lucide-react";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { useI18n } from "@/lib/i18n";
import { inWords } from "@/lib/say";

/** Settings: privacy and terms links, and deleting the account with everything in it (DELETE /api/account). */
const TEXT = {
  en: {
    title: "Your account and data", privacy: "Privacy policy", terms: "Terms of use",
    delete: "Delete my account", deleteText: "Removes all your trades, notes, settings and alerts, and your sign-in. This cannot be undone.",
    confirmTitle: "Delete your account?", confirmText: "Everything you stored in TraderBoard will be deleted straight away. To confirm, type {word} below.",
    word: "DELETE", cancel: "Cancel", go: "Delete everything", busy: "Deleting…",
    failed: "Your account was not deleted. Please try again.", partly: "Your data was deleted, but the sign-in could not be removed. Please contact us.",
  },
  ar: {
    title: "حسابك وبياناتك", privacy: "سياسة الخصوصية", terms: "شروط الاستخدام",
    delete: "حذف حسابي", deleteText: "يحذف جميع صفقاتك وملاحظاتك وإعداداتك وتنبيهاتك، وحساب الدخول. لا يمكن التراجع عن ذلك.",
    confirmTitle: "حذف حسابك؟", confirmText: "يُحذف فورًا كل ما حفظته في TraderBoard. للتأكيد، اكتب {word} في الأسفل.",
    word: "حذف", cancel: "إلغاء", go: "حذف كل شيء", busy: "جارٍ الحذف…",
    failed: "لم يُحذف حسابك. جرّب مرة ثانية.", partly: "حُذفت بياناتك، لكن تعذّر حذف حساب الدخول. تواصل معنا.",
  },
  tr: {
    title: "Hesabın ve verilerin", privacy: "Gizlilik politikası", terms: "Kullanım koşulları",
    delete: "Hesabımı sil", deleteText: "Tüm işlemlerini, notlarını, ayarlarını ve uyarılarını, ayrıca girişini siler. Bu işlem geri alınamaz.",
    confirmTitle: "Hesabın silinsin mi?", confirmText: "TraderBoard'da sakladığın her şey hemen silinecek. Onaylamak için aşağıya {word} yaz.",
    word: "ONAY", cancel: "Vazgeç", go: "Her şeyi sil", busy: "Siliniyor…",
    failed: "Hesabın silinmedi. Lütfen tekrar dene.", partly: "Verilerin silindi, ancak girişin kaldırılamadı. Lütfen bize yaz.",
  },
  zh: {
    title: "你的账户和数据", privacy: "隐私政策", terms: "使用条款",
    delete: "删除我的账户", deleteText: "删除你的所有交易、笔记、设置和提醒，以及登录账户。此操作无法撤销。",
    confirmTitle: "删除你的账户？", confirmText: "你在 TraderBoard 中保存的所有内容都会立即删除。请在下方输入 {word} 以确认。",
    word: "DELETE", cancel: "取消", go: "全部删除", busy: "正在删除…",
    failed: "账户未删除，请重试。", partly: "你的数据已删除，但登录账户未能删除。请联系我们。",
  },
  ru: {
    title: "Ваш аккаунт и данные", privacy: "Политика конфиденциальности", terms: "Условия использования",
    delete: "Удалить мой аккаунт", deleteText: "Удаляет все ваши сделки, заметки, настройки и уведомления, а также вход. Отменить это нельзя.",
    confirmTitle: "Удалить аккаунт?", confirmText: "Всё, что вы сохранили в TraderBoard, будет сразу удалено. Для подтверждения введите {word} ниже.",
    word: "DELETE", cancel: "Отмена", go: "Удалить всё", busy: "Удаление…",
    failed: "Аккаунт не удалён. Попробуйте ещё раз.", partly: "Ваши данные удалены, но вход удалить не удалось. Свяжитесь с нами.",
  },
  es: {
    title: "Tu cuenta y tus datos", privacy: "Política de privacidad", terms: "Condiciones de uso",
    delete: "Eliminar mi cuenta", deleteText: "Borra todas tus operaciones, notas, ajustes y alertas, y tu acceso. No se puede deshacer.",
    confirmTitle: "¿Eliminar tu cuenta?", confirmText: "Todo lo que guardaste en TraderBoard se borrará al instante. Para confirmar, escribe {word} abajo.",
    word: "DELETE", cancel: "Cancelar", go: "Borrarlo todo", busy: "Eliminando…",
    failed: "No se eliminó tu cuenta. Inténtalo de nuevo.", partly: "Se borraron tus datos, pero no se pudo eliminar el acceso. Contáctanos.",
  },
  ko: {
    title: "계정과 데이터", privacy: "개인정보 처리방침", terms: "이용약관",
    delete: "내 계정 삭제", deleteText: "모든 거래, 메모, 설정, 알림과 로그인 계정을 삭제합니다. 되돌릴 수 없습니다.",
    confirmTitle: "계정을 삭제할까요?", confirmText: "TraderBoard에 저장한 모든 것이 즉시 삭제됩니다. 확인하려면 아래에 {word}를 입력하세요.",
    word: "DELETE", cancel: "취소", go: "모두 삭제", busy: "삭제 중…",
    failed: "계정이 삭제되지 않았습니다. 다시 시도하세요.", partly: "데이터는 삭제되었지만 로그인 계정은 삭제하지 못했습니다. 저희에게 연락하세요.",
  },
};

export function AccountSection() {
  const { lang, dir } = useI18n();
  const t = TEXT[lang as keyof typeof TEXT] ?? inWords(TEXT.en);
  const { toast } = useToast();
  const { signOut } = useClerk();
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [before, after] = t.confirmText.split("{word}");

  const remove = async () => {
    setBusy(true);
    try {
      const r = await fetch("/api/account", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ confirm: "DELETE" }) });
      if (!r.ok) throw new Error(String(r.status));
      const { signInDeleted } = (await r.json()) as { signInDeleted: boolean };
      if (!signInDeleted) toast({ title: t.partly, variant: "destructive" });
      localStorage.clear();
      await signOut({ redirectUrl: import.meta.env.BASE_URL });
    } catch {
      toast({ title: t.failed, variant: "destructive" });
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="account-title" className="space-y-4 rounded-2xl border border-border bg-card p-6">
      <h2 id="account-title" className="text-lg font-semibold">{t.title}</h2>
      <nav className="flex flex-wrap gap-4 text-sm">
        <Link href="/privacy" className="text-primary hover:underline">{t.privacy}</Link>
        <Link href="/terms" className="text-primary hover:underline">{t.terms}</Link>
      </nav>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 p-4">
        <p className="min-w-0 flex-1 basis-60 text-sm text-muted-foreground">{t.deleteText}</p>
        <AlertDialog onOpenChange={() => setTyped("")}>
          <AlertDialogTrigger asChild>
            <Button variant="outline" className="gap-2 border-destructive/50 text-destructive hover:bg-destructive/10"><Trash2 className="h-4 w-4" />{t.delete}</Button>
          </AlertDialogTrigger>
          <AlertDialogContent dir={dir}>
            <AlertDialogHeader>
              <AlertDialogTitle>{t.confirmTitle}</AlertDialogTitle>
              <AlertDialogDescription>{before}<strong dir="ltr">{t.word}</strong>{after}</AlertDialogDescription>
            </AlertDialogHeader>
            <Input value={typed} onChange={e => setTyped(e.target.value)} aria-label={t.word} autoComplete="off" />
            <AlertDialogFooter>
              <AlertDialogCancel disabled={busy}>{t.cancel}</AlertDialogCancel>
              <Button variant="destructive" disabled={busy || typed.trim() !== t.word} onClick={remove}>{busy ? t.busy : t.go}</Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </section>
  );
}
