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
    SAVINGS("Savings and investments"),
    OTHER("Other");

    private final String label;

    Category(String label) {
        this.label = label;
    }

    public String getLabel() {
        return label;
    }
}
