package AutoOffer.ai.dto;

public enum AiTaskType {
    MATCH("match"),
    CV_TAILOR("cv_tailor"),
    COVER_LETTER("cover_letter"),
    SELECTOR_HELP("selector_help"),
    COMPRESS("compress");

    private final String dbValue;

    AiTaskType(String dbValue) {
        this.dbValue = dbValue;
    }

    public String dbValue() {
        return dbValue;
    }
}
