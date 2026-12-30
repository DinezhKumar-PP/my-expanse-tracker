package com.example.expensetracker.expense;

/** The names are stored in the database: add new ones freely, but do not rename existing ones. */
public enum Category {

    HOUSING("Rent and housing"),
    GROCERIES("Groceries"),
    EATING_OUT("Eating out"),
    TRANSPORT("Transport"),
    BILLS("Bills and recharges"),
    SHOPPING("Shopping"),
    HEALTH("Health"),
    EDUCATION("Education"),
    TRAVEL("Travel"),
    ENTERTAINMENT("Entertainment"),
    POCKET_MONEY("Pocket money"),
    EMI("EMI"),
    OTHER("Other"),

    // Money moved into savings or investments, and money moved back from there. It still belongs to the user.
    SAVINGS("Savings and investments"),
    SAVINGS_OUT("Taken out of savings");

    private final String label;

    Category(String label) {
        this.label = label;
    }

    public String getLabel() {
        return label;
    }

    /** Whether money in this category is gone, and not only moved. */
    public boolean isSpending() {
        return this != SAVINGS && this != SAVINGS_OUT;
    }

    /** Whether it says what the money was spent on, so that an expense needs no description. */
    public boolean saysEnough() {
        return isSpending() && this != OTHER;
    }
}
