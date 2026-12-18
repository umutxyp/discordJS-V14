//! The small page the browser shows after it comes back to the app's loopback
//! address, in the browser's language (Accept-Language), from the 30 Beatra
//! speaks.

pub struct Texts {
    pub done_title: &'static str,
    pub done_text: &'static str,
    pub cancelled_title: &'static str,
    pub close_tab: &'static str,
    pub failed: &'static str,
    pub other_window: &'static str,
}

const fn t(
    done_title: &'static str,
    done_text: &'static str,
    cancelled_title: &'static str,
    close_tab: &'static str,
    failed: &'static str,
    other_window: &'static str,
) -> Texts {
    Texts { done_title, done_text, cancelled_title, close_tab, failed, other_window }
}

const TABLE: &[(&str, Texts)] = &[
    ("en", t("You're signed in", "You can close this tab and go back to Beatra.", "Sign-in cancelled", "You can close this tab.", "Something went wrong. Try again from the app.", "This sign-in link is not for this window.")),
    ("tr", t("Giriş yapıldı", "Bu sekmeyi kapatıp Beatra'ya dönebilirsin.", "Giriş iptal edildi", "Bu sekmeyi kapatabilirsin.", "Bir şeyler ters gitti. Uygulamadan tekrar dene.", "Bu giriş bağlantısı bu pencere için değil.")),
    ("de", t("Du bist angemeldet", "Du kannst diesen Tab schließen und zu Beatra zurückkehren.", "Anmeldung abgebrochen", "Du kannst diesen Tab schließen.", "Etwas ist schiefgelaufen. Versuch es in der App erneut.", "Dieser Anmeldelink gehört nicht zu diesem Fenster.")),
    ("fr", t("Vous êtes connecté", "Vous pouvez fermer cet onglet et revenir à Beatra.", "Connexion annulée", "Vous pouvez fermer cet onglet.", "Un problème est survenu. Réessayez depuis l’application.", "Ce lien de connexion n’est pas destiné à cette fenêtre.")),
    ("es", t("Has iniciado sesión", "Puedes cerrar esta pestaña y volver a Beatra.", "Inicio de sesión cancelado", "Puedes cerrar esta pestaña.", "Algo salió mal. Inténtalo de nuevo desde la app.", "Este enlace de inicio de sesión no es para esta ventana.")),
    ("it", t("Accesso effettuato", "Puoi chiudere questa scheda e tornare a Beatra.", "Accesso annullato", "Puoi chiudere questa scheda.", "Qualcosa è andato storto. Riprova dall’app.", "Questo link di accesso non è per questa finestra.")),
    ("pt", t("Você entrou", "Você pode fechar esta aba e voltar ao Beatra.", "Login cancelado", "Você pode fechar esta aba.", "Algo deu errado. Tente novamente pelo app.", "Este link de login não é para esta janela.")),
    ("ru", t("Вы вошли", "Можно закрыть эту вкладку и вернуться в Beatra.", "Вход отменён", "Можно закрыть эту вкладку.", "Что-то пошло не так. Попробуйте ещё раз в приложении.", "Эта ссылка для входа не для этого окна.")),
    ("uk", t("Ви ввійшли", "Можна закрити цю вкладку й повернутися до Beatra.", "Вхід скасовано", "Можна закрити цю вкладку.", "Щось пішло не так. Спробуйте ще раз у застосунку.", "Це посилання для входу не для цього вікна.")),
    ("pl", t("Zalogowano", "Możesz zamknąć tę kartę i wrócić do Beatra.", "Logowanie anulowane", "Możesz zamknąć tę kartę.", "Coś poszło nie tak. Spróbuj ponownie w aplikacji.", "Ten link logowania nie jest dla tego okna.")),
    ("nl", t("Je bent ingelogd", "Je kunt dit tabblad sluiten en teruggaan naar Beatra.", "Inloggen geannuleerd", "Je kunt dit tabblad sluiten.", "Er ging iets mis. Probeer het opnieuw vanuit de app.", "Deze inloglink is niet voor dit venster.")),
    ("ro", t("Te-ai conectat", "Poți închide această filă și reveni la Beatra.", "Conectare anulată", "Poți închide această filă.", "Ceva n-a mers bine. Încearcă din nou din aplicație.", "Acest link de conectare nu este pentru această fereastră.")),
    ("sv", t("Du är inloggad", "Du kan stänga den här fliken och gå tillbaka till Beatra.", "Inloggningen avbröts", "Du kan stänga den här fliken.", "Något gick fel. Försök igen från appen.", "Den här inloggningslänken är inte för det här fönstret.")),
    ("no", t("Du er logget inn", "Du kan lukke denne fanen og gå tilbake til Beatra.", "Påloggingen ble avbrutt", "Du kan lukke denne fanen.", "Noe gikk galt. Prøv igjen fra appen.", "Denne påloggingslenken er ikke for dette vinduet.")),
    ("da", t("Du er logget ind", "Du kan lukke denne fane og gå tilbage til Beatra.", "Login annulleret", "Du kan lukke denne fane.", "Noget gik galt. Prøv igen fra appen.", "Dette loginlink er ikke til dette vindue.")),
    ("fi", t("Olet kirjautunut", "Voit sulkea tämän välilehden ja palata Beatraan.", "Kirjautuminen peruttu", "Voit sulkea tämän välilehden.", "Jokin meni vikaan. Yritä uudelleen sovelluksesta.", "Tämä kirjautumislinkki ei ole tätä ikkunaa varten.")),
    ("ja", t("サインインしました", "このタブを閉じて Beatra に戻ってください。", "サインインをキャンセルしました", "このタブを閉じてかまいません。", "問題が発生しました。アプリからもう一度お試しください。", "このサインインリンクはこのウィンドウ用ではありません。")),
    ("ko", t("로그인되었습니다", "이 탭을 닫고 Beatra로 돌아가세요.", "로그인이 취소되었습니다", "이 탭을 닫아도 됩니다.", "문제가 발생했습니다. 앱에서 다시 시도하세요.", "이 로그인 링크는 이 창을 위한 것이 아닙니다.")),
    ("zh-CN", t("已登录", "你可以关闭此标签页并返回 Beatra。", "已取消登录", "你可以关闭此标签页。", "出了点问题。请在应用中重试。", "此登录链接不属于这个窗口。")),
    ("zh-TW", t("已登入", "你可以關閉此分頁並返回 Beatra。", "已取消登入", "你可以關閉此分頁。", "發生問題。請在應用程式中再試一次。", "此登入連結不屬於這個視窗。")),
    ("id", t("Kamu sudah masuk", "Kamu bisa menutup tab ini dan kembali ke Beatra.", "Proses masuk dibatalkan", "Kamu bisa menutup tab ini.", "Terjadi masalah. Coba lagi dari aplikasi.", "Tautan masuk ini bukan untuk jendela ini.")),
    ("ms", t("Anda telah log masuk", "Anda boleh menutup tab ini dan kembali ke Beatra.", "Log masuk dibatalkan", "Anda boleh menutup tab ini.", "Ada masalah. Cuba lagi dari aplikasi.", "Pautan log masuk ini bukan untuk tetingkap ini.")),
    ("fil", t("Naka-sign in ka na", "Puwede mo nang isara ang tab na ito at bumalik sa Beatra.", "Kinansela ang pag-sign in", "Puwede mo nang isara ang tab na ito.", "May nangyaring mali. Subukang muli mula sa app.", "Hindi para sa window na ito ang link na ito.")),
    ("vi", t("Bạn đã đăng nhập", "Bạn có thể đóng thẻ này và quay lại Beatra.", "Đã hủy đăng nhập", "Bạn có thể đóng thẻ này.", "Đã xảy ra lỗi. Hãy thử lại từ ứng dụng.", "Liên kết đăng nhập này không dành cho cửa sổ này.")),
    ("th", t("ลงชื่อเข้าใช้แล้ว", "คุณปิดแท็บนี้แล้วกลับไปที่ Beatra ได้เลย", "ยกเลิกการลงชื่อเข้าใช้แล้ว", "คุณปิดแท็บนี้ได้เลย", "เกิดข้อผิดพลาด โปรดลองอีกครั้งจากแอป", "ลิงก์ลงชื่อเข้าใช้นี้ไม่ได้มีไว้สำหรับหน้าต่างนี้")),
    ("hi", t("आप साइन इन हो गए हैं", "आप यह टैब बंद करके Beatra पर लौट सकते हैं।", "साइन-इन रद्द हुआ", "आप यह टैब बंद कर सकते हैं।", "कुछ गड़बड़ हो गई। ऐप से फिर से कोशिश करें।", "यह साइन-इन लिंक इस विंडो के लिए नहीं है।")),
    ("bn", t("আপনি সাইন ইন করেছেন", "এই ট্যাবটি বন্ধ করে Beatra-তে ফিরে যেতে পারেন।", "সাইন-ইন বাতিল হয়েছে", "এই ট্যাবটি বন্ধ করতে পারেন।", "কিছু একটা সমস্যা হয়েছে। অ্যাপ থেকে আবার চেষ্টা করুন।", "এই সাইন-ইন লিংকটি এই উইন্ডোর জন্য নয়।")),
    ("ur", t("آپ سائن اِن ہو گئے", "آپ یہ ٹیب بند کر کے Beatra پر واپس جا سکتے ہیں۔", "سائن اِن منسوخ ہو گیا", "آپ یہ ٹیب بند کر سکتے ہیں۔", "کچھ غلط ہو گیا۔ ایپ سے دوبارہ کوشش کریں۔", "یہ سائن اِن لنک اس ونڈو کے لیے نہیں ہے۔")),
    ("ar", t("تم تسجيل دخولك", "يمكنك إغلاق علامة التبويب هذه والعودة إلى Beatra.", "تم إلغاء تسجيل الدخول", "يمكنك إغلاق علامة التبويب هذه.", "حدث خطأ ما. حاول مرة أخرى من التطبيق.", "رابط تسجيل الدخول هذا ليس لهذه النافذة.")),
    ("fa", t("وارد شدید", "می‌توانید این زبانه را ببندید و به Beatra برگردید.", "ورود لغو شد", "می‌توانید این زبانه را ببندید.", "مشکلی پیش آمد. از داخل برنامه دوباره تلاش کنید.", "این پیوند ورود برای این پنجره نیست.")),
];

/// The best match for an Accept-Language header, English otherwise.
pub fn pick(accept_language: &str) -> (&'static str, &'static Texts) {
    for part in accept_language.split(',').take(10) {
        let tag = part.split(';').next().unwrap_or("").trim().to_ascii_lowercase();
        if tag.is_empty() {
            continue;
        }
        let code = if tag.starts_with("zh") {
            if ["tw", "hk", "mo", "hant"].iter().any(|r| tag.contains(r)) { "zh-TW" } else { "zh-CN" }
        } else if tag.starts_with("nb") || tag.starts_with("nn") {
            "no"
        } else if tag.starts_with("tl") {
            "fil"
        } else {
            tag.split('-').next().unwrap_or("")
        };
        if let Some((c, texts)) = TABLE.iter().find(|(c, _)| c.eq_ignore_ascii_case(code)) {
            return (c, texts);
        }
    }
    (TABLE[0].0, &TABLE[0].1)
}

pub fn is_rtl(code: &str) -> bool {
    matches!(code, "ar" | "fa" | "ur")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn picks_language() {
        assert_eq!(pick("tr-TR,tr;q=0.9,en;q=0.8").0, "tr");
        assert_eq!(pick("zh-Hant-TW").0, "zh-TW");
        assert_eq!(pick("zh-CN,zh;q=0.9").0, "zh-CN");
        assert_eq!(pick("nb-NO").0, "no");
        assert_eq!(pick("xx, de;q=0.5").0, "de");
        assert_eq!(pick("").0, "en");
        assert_eq!(TABLE.len(), 30);
    }
}
