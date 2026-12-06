import React from 'react';
import FeatureCards from '../components/home/FeatureCards';
import LinkAnatomy from '../components/home/LinkAnatomy';

/**
 * Services: what Catch the Phish provides. The landing page keeps only the basics;
 * the full list of services and the "how it works" explainer live here.
 */
export default function Services({ setActivePage }) {
  return (
    <div className="pt-6 sm:pt-10">
      <h1 className="sr-only">Services</h1>
      <FeatureCards setActivePage={setActivePage} />
      <LinkAnatomy />
    </div>
  );
}