package com.christiansdeck.holybiblegpt;

/**
 * Lets Chrome hand web notifications and other Trusted Web Activity events
 * to this app. Required for daily-verse notifications from the website.
 */
public class DelegationService extends com.google.androidbrowserhelper.trusted.DelegationService {
}
