package com.discord.main;

public class MainActivity extends android.app.Activity {
    public static final String AUTHORITY = "com.discord.fileprovider";

    public String share() {
        return "content://com.discord.fileprovider/share" + AUTHORITY;
    }
}
