package com.example.expensetracker.broker;

/** The names are stored in the database: add new ones freely, but do not rename existing ones. */
enum Broker {

    GROWW("Groww"),
    INDMONEY("INDmoney"),
    DHAN("Dhan");

    private final String label;

    Broker(String label) {
        this.label = label;
    }

    String getLabel() {
        return label;
    }
}
