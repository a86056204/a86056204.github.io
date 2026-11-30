package com.utrgames.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class AgeTest {
    @Test
    public void unsureAgesCountAsYounger() {
        assertEquals(Age.Group.CHILD, Age.group(2026, 2026));
        assertEquals(Age.Group.CHILD, Age.group(2013, 2026)); // 12 or 13
        assertEquals(Age.Group.TEEN, Age.group(2012, 2026));  // 13 or 14
        assertEquals(Age.Group.TEEN, Age.group(2008, 2026));  // 17 or 18
        assertEquals(Age.Group.ADULT, Age.group(2007, 2026));
    }

    @Test
    public void impossibleYearsAreRefused() {
        assertTrue(Age.plausible(2026, 2026));
        assertTrue(Age.plausible(1927, 2026));
        assertFalse(Age.plausible(2027, 2026));
        assertFalse(Age.plausible(1906, 2026));
        assertFalse(Age.plausible(0, 2026));
    }
}
