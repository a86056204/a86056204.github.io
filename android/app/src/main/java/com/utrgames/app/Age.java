package com.utrgames.app;

/** Turns a birth year into an age group. When in doubt, the player is the younger one. */
final class Age {
    enum Group { CHILD, TEEN, ADULT }

    private Age() {}

    static boolean plausible(int birthYear, int thisYear) {
        return birthYear <= thisYear && birthYear > thisYear - 120;
    }

    static Group group(int birthYear, int thisYear) {
        // Only the year is known, so assume this year's birthday hasn't happened yet.
        int age = thisYear - birthYear - 1;
        if (age < 13) return Group.CHILD;
        if (age < 18) return Group.TEEN;
        return Group.ADULT;
    }
}
